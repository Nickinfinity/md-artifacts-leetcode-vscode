import type { LiteralPattern } from '../../shared/literal-pattern.js';
import { SourceScanner, type KnownCalls, type LoopScan } from './source-scanner.js';

/**
 * What a `'` is in a language: always a string in Java, JavaScript and TypeScript; in Rust a character
 * only when one closes at once, else a lifetime or a loop label, which must survive the stripping.
 */
type SingleQuoteRole = 'string' | 'char-or-lifetime';
/**
 * A loop header without parentheses: `for`, `while` or Rust's `loop`, maybe after a `'label:`. The
 * final `\b` keeps `looper_state {` out. Labels exist to leave nested loops, so missing them would lose
 * depth where the estimate forgives least.
 */
const PAREN_FREE_LOOP_HEADER = /^\s*(?:'[A-Za-z_]\w*\s*:\s*)?(?:for|while|loop)\b/;

/**
 * The scanner of languages with braces. It keeps a stack of blocks and marks the loop bodies, so an
 * `if` or a function around a loop adds no depth.
 *
 * Pattern: Template Method (concrete)
 *
 * @example
 * new BraceScanner('rust', calls, pattern, 'char-or-lifetime').scan('for i in 0..n {}').maxDepth; // → 1
 */
export class BraceScanner extends SourceScanner {
	/**
	 * Takes what differs between the brace languages.
	 *
	 * @param language    - Canonical `languageId`.
	 * @param calls       - Its known library calls.
	 * @param pattern     - Escapes the function name.
	 * @param singleQuote - What a `'` is in the language.
	 *
	 * @example
	 * new BraceScanner('java', calls, pattern);
	 */
	constructor(language: string, calls: KnownCalls, pattern: LiteralPattern, private readonly singleQuote: SingleQuoteRole = 'string') {
		super(language, calls, pattern);
	}
	/**
	 * One character at a time: nesting and escapes inside strings defeat a single expression.
	 *
	 * @param code - The candidate.
	 * @returns The source with comments and string bodies blanked.
	 *
	 * @inheritdoc
	 *
	 * @example
	 * this.strip('int x = 1; // for (;;) {}');
	 */
	protected strip(code: string): string {
		const out: string[] = [];
		let i = 0;
		const n = code.length;

		while (i < n) {
			const ch = code[i];
			const next = code[i + 1];

			if (ch === '/' && next === '/') { i = this.consumeLineComment(code, i, out); continue; }
			if (ch === '/' && next === '*') { i = this.consumeBlockComment(code, i, out); continue; }
			if (ch === '"' || ch === '`') { i = this.consumeCLikeString(code, i, ch, out); continue; }
			if (ch === '\'') {
				if (this.singleQuote === 'string' || this.opensCharLiteral(code, i)) {
					i = this.consumeCLikeString(code, i, ch, out);
					continue;
				}
				// Rust lifetime or loop label — an ordinary token, not a quote.
				out.push(ch);
				i++;
				continue;
			}

			out.push(ch);
			i++;
		}
		return out.join('');
	}
	/**
	 * @param code - A stripped source.
	 * @returns Deepest loop nesting and whether an early exit was found.
	 *
	 * @inheritdoc
	 *
	 * @example
	 * this.loops('do { } while (x);');
	 */
	protected loops(code: string): LoopScan {
		const stack: boolean[] = [];
		let depth = 0;
		let max = 0;
		let hasEarlyReturn = false;

		for (let i = 0; i < code.length; i++) {
			const ch = code[i];
			if (depth > 0 && (this.matchesWordAt(code, i, 'return') || this.matchesWordAt(code, i, 'break'))) {
				hasEarlyReturn = true;
			}
			if (ch === '{') {
				const isLoop = this.isLoopBrace(code, i);
				stack.push(isLoop);
				if (isLoop) { depth++; if (depth > max) { max = depth; } }
			} else if (ch === '}') {
				if (stack.pop()) { depth--; }
			}
		}
		return { maxDepth: max, hasEarlyReturn };
	}
	/**
	 * A character closes almost at once (`'x'`, `'\n'`, `'\u{1F600}'`). Taking a lifetime or a label for a
	 * quote would blank the rest of the source and grade real work as `O(1)`.
	 *
	 * @param code - The source.
	 * @param pos  - Where the `'` is.
	 * @returns Whether a character literal opens there.
	 *
	 * @example
	 * this.opensCharLiteral("&'a str", 1); // → false
	 */
	private opensCharLiteral(code: string, pos: number): boolean {
		if (code[pos + 1] !== '\\') { return code[pos + 2] === '\''; }

		// Escaped form — scan a short window for the closing quote.
		for (let k = pos + 2; k < Math.min(code.length, pos + 12); k++) {
			if (code[k] === '\'') { return true; }
			if (code[k] === '\n') { return false; }
		}
		return false;
	}
	/**
	 * Blanks a block comment.
	 *
	 * @param code  - The source.
	 * @param start - Where the comment opens.
	 * @param out   - Receives spaces and the line breaks.
	 * @returns Where the comment ends.
	 *
	 * @example
	 * this.consumeBlockComment(source, 0, out); // → position after the closing mark
	 */
	private consumeBlockComment(code: string, start: number, out: string[]): number {
		let i = start;
		out.push(' ', ' ');
		i += 2;
		while (i < code.length && !(code[i] === '*' && code[i + 1] === '/')) {
			out.push(code[i] === '\n' ? '\n' : ' ');
			i++;
		}
		if (i < code.length) { out.push(' ', ' '); i += 2; }
		return i;
	}
	/**
	 * Blanks a quoted literal, its escapes included.
	 *
	 * @param code  - The source.
	 * @param start - Where the string opens.
	 * @param quote - The quote that closes it.
	 * @param out   - Receives spaces and the line breaks.
	 * @returns Where the string ends.
	 *
	 * @example
	 * this.consumeCLikeString('"a"', 0, '"', out); // → 3
	 */
	private consumeCLikeString(code: string, start: number, quote: string, out: string[]): number {
		let i = start;
		out.push(' ');
		i++;
		while (i < code.length && code[i] !== quote) {
			if (code[i] === '\\' && i + 1 < code.length) { out.push(' ', ' '); i += 2; continue; }
			out.push(code[i] === '\n' ? '\n' : ' ');
			i++;
		}
		if (i < code.length) { out.push(' '); i++; }
		return i;
	}
	/**
	 * Looks for a whole word at one place.
	 *
	 * @param code - The source.
	 * @param i    - Where to look.
	 * @param word - The word.
	 * @returns Whether the whole word starts there.
	 *
	 * @example
	 * this.matchesWordAt('breakfast', 0, 'break'); // → false
	 */
	private matchesWordAt(code: string, i: number, word: string): boolean {
		if (code.slice(i, i + word.length) !== word) { return false; }
		const before = code[i - 1];
		const after = code[i + word.length];
		return !this.isWordChar(before) && !this.isWordChar(after);
	}
	/**
	 * Tells an identifier character.
	 *
	 * @param c - A character, or none past an end.
	 * @returns Whether it belongs to an identifier.
	 *
	 * @example
	 * this.isWordChar('_'); // → true
	 */
	private isWordChar(c: string | undefined): boolean {
		return !!c && /[A-Za-z0-9_$]/.test(c);
	}
	/**
	 * A loop body follows `for (…)`, `while (…)`, `do`, or a header without parentheses.
	 *
	 * @param code     - A stripped source.
	 * @param bracePos - Where the `{` is.
	 * @returns Whether it opens a loop body.
	 *
	 * @example
	 * this.isLoopBrace('loop {', 5); // → true
	 */
	private isLoopBrace(code: string, bracePos: number): boolean {
		let j = bracePos - 1;
		while (j >= 0 && /\s/.test(code[j])) { j--; }

		if (code[j] === ')') { return this.headerWordBeforeParen(code, j) !== null; }

		let wordEnd = j;
		while (j >= 0 && /[A-Za-z_]/.test(code[j])) { j--; }
		if (code.slice(j + 1, wordEnd + 1) === 'do') { return true; }

		return PAREN_FREE_LOOP_HEADER.test(this.precedingStatement(code, bracePos));
	}
	/**
	 * Cuts out what stands before a brace.
	 *
	 * @param code     - A stripped source.
	 * @param bracePos - Where the `{` is.
	 * @returns The text since the last `{`, `}` or `;`.
	 *
	 * @example
	 * this.precedingStatement('a; while x {', 11); // → ' while x '
	 */
	private precedingStatement(code: string, bracePos: number): string {
		let k = bracePos - 1;
		while (k >= 0 && code[k] !== '{' && code[k] !== '}' && code[k] !== ';') { k--; }
		return code.slice(k + 1, bracePos);
	}
	/**
	 * Finds the loop word before a parenthesised header.
	 *
	 * @param code          - A stripped source.
	 * @param closeParenIdx - Where the `)` is.
	 * @returns `for` or `while` when it stands before the matching `(`, else `null`.
	 *
	 * @example
	 * this.headerWordBeforeParen('if (x)', 5); // → null
	 */
	private headerWordBeforeParen(code: string, closeParenIdx: number): string | null {
		let depth = 1;
		let k = closeParenIdx - 1;
		while (k >= 0 && depth > 0) {
			if (code[k] === ')') { depth++; }
			else if (code[k] === '(') { depth--; }
			k--;
		}
		if (depth !== 0) { return null; }

		let n = k;
		while (n >= 0 && /\s/.test(code[n])) { n--; }
		const wordEnd = n;
		while (n >= 0 && /[A-Za-z_]/.test(code[n])) { n--; }
		const word = code.slice(n + 1, wordEnd + 1);
		return word === 'for' || word === 'while' ? word : null;
	}
}
