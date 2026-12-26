/**
 * Turns text into the source of a pattern that matches exactly that text.
 *
 * Every name from an exercise (a function, a language) goes through it on its way into a `RegExp`,
 * so that `a.b` or `f[x]` is matched as written.
 *
 * Pattern: Adapter
 *
 * @example
 * const literal = new LiteralPattern();
 */
export class LiteralPattern {
	/**
	 * Puts a backslash before every character that means something in a pattern.
	 *
	 * @param text - The text to match.
	 * @returns The source for `new RegExp(…)`, a text and not a `RegExp`.
	 *
	 * @example
	 * new RegExp(literal.escape('a.b(c)')).test('axb(c)'); // → false
	 */
	escape(text: string): string {
		return text.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
	}
}
