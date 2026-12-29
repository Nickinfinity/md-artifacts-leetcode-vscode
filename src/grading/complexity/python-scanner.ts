import { SourceScanner, type LoopScan } from './source-scanner.js';

/**
 * One open indentation block.
 *
 * Pattern: DTO
 *
 * @example
 * const block: PyBlock = { indent: 4, loop: true };
 */
interface PyBlock { indent: number; loop: boolean }

/**
 * The scanner of Python: nesting is indentation. A `for` or `while` header opens a block, and a line at
 * or left of its indent closes it. The `for` clauses of a comprehension are counted per line.
 *
 * Pattern: Template Method (concrete)
 *
 * @example
 * new PythonScanner('python', calls, pattern).scan('for i in xs:\n\tfor j in xs:\n\t\tpass').maxDepth; // → 2
 */
export class PythonScanner extends SourceScanner {
	/**
	 * @param code - The candidate.
	 * @returns The source with comments and string bodies blanked.
	 *
	 * @inheritdoc
	 *
	 * @example
	 * this.strip("x = 'for'  # while");
	 */
	protected strip(code: string): string {
		const out: string[] = [];
		let i = 0;
		const n = code.length;

		while (i < n) {
			const ch = code[i];
			if (ch === '#') { i = this.consumeLineComment(code, i, out); continue; }
			if (ch === '"' || ch === '\'') { i = this.consumePythonString(code, i, ch, out); continue; }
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
	 * this.loops('[x for x in xs for y in ys]'); // → { maxDepth: 2, hasEarlyReturn: false }
	 */
	protected loops(code: string): LoopScan {
		const lines = code.split('\n');
		const stack: PyBlock[] = [];
		let depth = 0;
		let max = 0;
		let hasEarlyReturn = false;

		for (const raw of lines) {
			const trimmed = raw.trim();
			if (trimmed === '') { continue; }
			const indent = raw.length - raw.trimStart().length;

			while (stack.length > 0 && stack[stack.length - 1].indent >= indent) {
				const popped = stack.pop();
				if (popped?.loop) { depth--; }
			}

			if (depth > 0 && /^(return|break)\b/.test(trimmed)) { hasEarlyReturn = true; }

			if (/^(for|while)\b.*:\s*$/.test(trimmed)) {
				stack.push({ indent, loop: true });
				depth++;
				if (depth > max) { max = depth; }
			} else if (trimmed.endsWith(':')) {
				stack.push({ indent, loop: false });
			}
		}

		const comprehensionMax = this.maxComprehensionDepth(lines);
		return { maxDepth: Math.max(max, comprehensionMax), hasEarlyReturn };
	}
	/**
	 * Blanks a string literal.
	 *
	 * @param code  - The source.
	 * @param start - Where the string opens.
	 * @param quote - `'` or `"`.
	 * @param out   - Receives spaces.
	 * @returns Where the string ends.
	 *
	 * @example
	 * this.consumePythonString("'a'", 0, "'", out); // → 3
	 */
	private consumePythonString(code: string, start: number, quote: string, out: string[]): number {
		const isTriple = code[start + 1] === quote && code[start + 2] === quote;
		if (isTriple) { return this.consumeTriplePythonString(code, start, quote, out); }

		let i = start;
		out.push(' ');
		i++;
		while (i < code.length && code[i] !== quote && code[i] !== '\n') {
			if (code[i] === '\\' && i + 1 < code.length) { out.push(' ', ' '); i += 2; continue; }
			out.push(' ');
			i++;
		}
		if (i < code.length && code[i] === quote) { out.push(' '); i++; }
		return i;
	}
	/**
	 * Blanks a triple-quoted string, its line breaks kept.
	 *
	 * @param code  - The source.
	 * @param start - Where the three quotes open.
	 * @param quote - `'` or `"`.
	 * @param out   - Receives spaces and the line breaks.
	 * @returns Where the string ends.
	 *
	 * @example
	 * this.consumeTriplePythonString("'''a'''", 0, "'", out); // → 7
	 */
	private consumeTriplePythonString(code: string, start: number, quote: string, out: string[]): number {
		let i = start;
		out.push(' ', ' ', ' ');
		i += 3;
		while (i < code.length && !(code[i] === quote && code[i + 1] === quote && code[i + 2] === quote)) {
			out.push(code[i] === '\n' ? '\n' : ' ');
			i++;
		}
		if (i < code.length) { out.push(' ', ' ', ' '); i += 3; }
		return i;
	}
	/**
	 * Headers of statements are skipped here; the indentation stack counts them.
	 *
	 * @param lines - The stripped lines.
	 * @returns Most `for … in` clauses on one line.
	 *
	 * @example
	 * this.maxComprehensionDepth(['[x for x in xs for y in ys]']); // → 2
	 */
	private maxComprehensionDepth(lines: string[]): number {
		let max = 0;
		for (const raw of lines) {
			const trimmed = raw.trim();
			if (trimmed.startsWith('for ') || trimmed.startsWith('while ')) { continue; }

			const re = /\bfor\s+\S+\s+in\s+/g;
			let count = 0;
			while (re.exec(trimmed) !== null) { count++; }
			if (count > max) { max = count; }
		}
		return max;
	}
}
