/**
 * Writes a JSON value of a case as a literal of a language. The walk through the value is here; a
 * language fills in strings, lists and maps. Case values are untrusted, so every string goes through
 * `text`, which must leave no way out of its own quotes.
 *
 * Pattern: Template Method
 *
 * @example
 * new PythonLiterals().write([true, null]); // → '[True, None]'
 */
export abstract class LiteralWriter {
	/**
	 * Writes it in the language.
	 *
	 * @param value        - Any JSON value, or `undefined` for a missing input.
	 * @param declaredType - The `params:` type, when one is known. Only Java reads it, and only to name
	 *                       the element type of an empty list.
	 * @returns The literal.
	 *
	 * @example
	 * new JavaLiterals(new JavaSyntax()).write([], 'int[]'); // → 'new int[]{}'
	 */
	write(value: unknown, declaredType?: string): string {
		if (value === null || value === undefined) { return this.nothing(value); }
		if (typeof value === 'boolean') { return this.truth(value); }
		if (typeof value === 'string') { return this.text(value); }
		if (Array.isArray(value)) { return this.list(value, value.map(item => this.write(item)).join(', '), declaredType); }
		if (typeof value === 'object') {
			return this.record(Object.entries(value).map(([key, item]) => [this.text(key), this.write(item)]));
		}
		return String(value);
	}
	/**
	 * Writes a missing value.
	 *
	 * @param value - `null` or `undefined`.
	 * @returns How the language writes no value.
	 *
	 * @example
	 * this.nothing(null); // → 'None' in Python
	 */
	protected abstract nothing(value: null | undefined): string;
	/**
	 * Writes a boolean.
	 *
	 * @param value - The boolean.
	 * @returns The literal.
	 *
	 * @example
	 * this.truth(true); // → 'true'
	 */
	protected truth(value: boolean): string { return String(value); }
	/**
	 * Writes a string, escaped for its quotes.
	 *
	 * @param value - The raw string.
	 * @returns The quoted literal; the JSON form, unless a language overrides it.
	 *
	 * @example
	 * this.text('a"b'); // → '"a\\"b"'
	 */
	protected text(value: string): string { return JSON.stringify(value); }
	/**
	 * Writes a list.
	 *
	 * @param _items        - The raw elements, for a language that types its list.
	 * @param written       - The elements as literals, joined by `, `.
	 * @param _declaredType - The `params:` type, when one is known.
	 * @returns The list literal.
	 *
	 * @example
	 * this.list([1], '1'); // → '[1]'
	 */
	protected list(_items: readonly unknown[], written: string, _declaredType?: string): string { return `[${written}]`; }
	/**
	 * Writes a map.
	 *
	 * @param entries - Key and value of each entry, both as literals.
	 * @returns The map literal.
	 *
	 * @example
	 * this.record([['"a"', '1']]); // → '{"a": 1}'
	 */
	protected record(entries: readonly (readonly [string, string])[]): string {
		const pairs = entries.map(([key, value]) => `${key}: ${value}`).join(', ');
		return `{${pairs}}`;
	}
}
