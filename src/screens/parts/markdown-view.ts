import type { Html } from 'md-artifacts-client-lib-ts/html';

/**
 * The block shapes this renderer understands. Anything else is a paragraph —
 * an unsupported construct degrades to its literal text, never to markup.
 */
type BlockKind = 'p' | 'ul' | 'ol' | 'quote' | 'h';

/**
 * One run of consecutive lines that share a block kind.
 *
 * Pattern: DTO
 *
 * @example
 * const block: Block = { kind: 'ul', lines: ['a', 'b'] };
 */
interface Block {
	readonly kind: BlockKind;
	/** Marker-stripped line texts, in source order. */
	readonly lines: string[];
}

const HEADING_RE = /^#{1,6}\s+(.*)$/;
const QUOTE_RE   = /^>\s?(.*)$/;
const UL_RE      = /^[-*]\s+(.*)$/;
const OL_RE      = /^\d+\.\s+(.*)$/;

/** Split on code spans, keeping them — everything captured stays literal. */
const CODE_SPAN_RE = /(`[^`]+`)/;
const LINK_RE      = /\[([^\]]*)\]\(([^)\s]+)\)/g;
const BOLD_RE      = /\*\*([^*]+)\*\*/g;
const ITALIC_RE    = /\*([^*]+)\*/g;

/**
 * Renders a **small, fixed** Markdown subset to HTML for the preview panel:
 * paragraphs, headings, `-`/`*` and numbered lists, blockquotes, inline code,
 * bold, italics, and `http(s)` links.
 *
 * The artifact description is untrusted input, so this is a *whitelist*
 * renderer, not a parser with an HTML passthrough: the source is escaped
 * **first** and markup is only ever added by the rules above. Raw HTML in the
 * `.md` therefore renders as visible text, and a link whose scheme is not
 * `http`/`https` (`javascript:`, `data:`, or a vault-relative path that means
 * nothing in a webview) renders as its label alone.
 *
 * Pattern: Composite (leaf)
 *
 * @example
 * const view = new MarkdownView(new Html());
 */
export class MarkdownView {
	/**
	 * Takes what escapes the source.
	 *
	 * @param html - Escapes each text before a mark is added to it.
	 *
	 * @example
	 * new MarkdownView(new Html());
	 */
	constructor(private readonly html: Html) {}

	/**
	 * Renders one text.
	 *
	 * @param src - Raw Markdown text, untrusted.
	 * @returns HTML safe to interpolate into the webview; `''` for blank input.
	 *
	 * @example
	 * view.render('use `npm ci`'); // → '<p>use <code>npm ci</code></p>'
	 */
	render(src: string): string {
		return this.toBlocks(src.replaceAll('\r\n', '\n').split('\n')).map(block => this.block(block)).join('');
	}

	/**
	 * Groups lines into blocks — a blank line or a change of kind ends the current
	 * one, and a heading is always alone.
	 *
	 * @param lines - Source lines, newline-free.
	 * @returns Blocks in source order; `[]` when every line is blank.
	 *
	 * @example
	 * this.toBlocks(['- a', '- b']); // → [{ kind: 'ul', lines: ['a', 'b'] }]
	 */
	private toBlocks(lines: readonly string[]): Block[] {
		const blocks: Block[] = [];
		let current: { kind: BlockKind; lines: string[] } | null = null;

		for (const line of lines) {
			if (line.trim() === '') { current = null; continue; }

			const { kind, text } = this.classify(line);
			if (current && current.kind === kind && kind !== 'h') {
				current.lines.push(text);
			} else {
				current = { kind, lines: [text] };
				blocks.push(current);
			}
		}

		return blocks;
	}

	/**
	 * Reads one line's block kind and strips its marker.
	 *
	 * @param line - One source line.
	 * @returns Its kind and the text left once the marker is removed.
	 *
	 * @example
	 * this.classify('> note'); // → { kind: 'quote', text: 'note' }
	 */
	private classify(line: string): { kind: BlockKind; text: string } {
		const heading = HEADING_RE.exec(line);
		if (heading) { return { kind: 'h', text: heading[1] }; }

		const quote = QUOTE_RE.exec(line);
		if (quote) { return { kind: 'quote', text: quote[1] }; }

		const bullet = UL_RE.exec(line);
		if (bullet) { return { kind: 'ul', text: bullet[1] }; }

		const numbered = OL_RE.exec(line);
		if (numbered) { return { kind: 'ol', text: numbered[1] }; }

		return { kind: 'p', text: line.trim() };
	}

	/**
	 * Renders one block. A quote recurses, so a list or paragraph inside it is
	 * rendered by the same rules rather than a second, drifting implementation.
	 *
	 * @param block - One grouped block.
	 * @returns Its HTML.
	 *
	 * @example
	 * this.block({ kind: 'ul', lines: ['a'] }); // → '<ul><li>a</li></ul>'
	 */
	private block(block: Block): string {
		switch (block.kind) {
			case 'h':     return `<h4>${this.inline(block.lines[0])}</h4>`;
			case 'ul':    return `<ul>${this.listItems(block.lines)}</ul>`;
			case 'ol':    return `<ol>${this.listItems(block.lines)}</ol>`;
			case 'quote': return `<blockquote>${this.render(block.lines.join('\n'))}</blockquote>`;
			default:      return `<p>${this.inline(block.lines.join(' '))}</p>`;
		}
	}

	/**
	 * Wraps each stripped list line in an `<li>`.
	 *
	 * @param lines - The lines of one list.
	 * @returns The items, without the list around them.
	 *
	 * @example
	 * this.listItems(['a']); // → '<li>a</li>'
	 */
	private listItems(lines: readonly string[]): string {
		return lines.map(line => `<li>${this.inline(line)}</li>`).join('');
	}

	/**
	 * Renders inline markup, leaving code spans untouched — the split keeps them
	 * whole so `` `a **b**` `` cannot grow a `<strong>` inside its own literal.
	 *
	 * @param text - One block's text.
	 * @returns HTML for that text.
	 *
	 * @example
	 * this.inline('`a **b**`'); // → '<code>a **b**</code>'
	 */
	private inline(text: string): string {
		return text
			.split(CODE_SPAN_RE)
			.map(segment => (segment.startsWith('`') && segment.endsWith('`') && segment.length > 1
				? `<code>${this.html.escape(segment.slice(1, -1))}</code>`
				: this.markedText(segment)))
			.join('');
	}

	/**
	 * Escapes one non-code segment, then applies links, bold, and italics **in that
	 * order** — escaping first is what makes every later rule safe to run.
	 *
	 * @param segment - Raw text with no code span in it.
	 * @returns Escaped HTML with the inline rules applied.
	 *
	 * @example
	 * this.markedText('**loud**'); // → '<strong>loud</strong>'
	 */
	private markedText(segment: string): string {
		return this.html.escape(segment)
			.replaceAll(LINK_RE, (whole, label: string, url: string) => this.link(whole, label, url))
			.replaceAll(BOLD_RE, '<strong>$1</strong>')
			.replaceAll(ITALIC_RE, '<em>$1</em>');
	}

	/**
	 * Renders one link, or just its label when the scheme is not `http(s)`.
	 *
	 * A relative path is dropped deliberately: it resolves against the webview's
	 * own URI, never the vault, so an anchor would be a promise the panel cannot
	 * keep. `javascript:` and `data:` are dropped because they are the attack.
	 *
	 * @param whole - The full matched `[label](url)`, returned when the label is empty.
	 * @param label - Already-escaped link text.
	 * @param url   - Already-escaped target.
	 * @returns An anchor, the bare label, or the original text.
	 *
	 * @example
	 * this.link('[d](https://x.test)', 'd', 'https://x.test');
	 * // → '<a href="https://x.test">d</a>'
	 */
	private link(whole: string, label: string, url: string): string {
		const scheme = url.toLowerCase();
		if (scheme.startsWith('http://') || scheme.startsWith('https://')) {
			return `<a href="${url}">${label}</a>`;
		}
		return label === '' ? whole : label;
	}
}
