/**
 * Writes a value so that equal values give equal text: object keys sorted, no whitespace anywhere.
 *
 * Both sides of a test comparison go through it, and every test environment emits the same shape
 * from inside its own language. Without it, Java's `Arrays.toString` (`[0, 1]`) could never equal
 * `JSON.stringify` (`[0,1]`), and two objects that differ only in key order would compare unequal.
 *
 * Pattern: Adapter
 *
 * @example
 * const json = new CanonicalJson();
 */
export class CanonicalJson {
	/**
	 * Writes one value. `undefined` becomes `null`, so that a function that forgets to return gives
	 * something that can be compared.
	 *
	 * @param value - Any JSON-compatible value.
	 * @returns Canonical JSON text.
	 *
	 * @example
	 * json.write({ b: 1, a: [2, 3] }); // → '{"a":[2,3],"b":1}'
	 */
	write(value: unknown): string {
		if (value === null || value === undefined) { return 'null'; }
		if (Array.isArray(value)) {
			return `[${value.map(item => this.write(item)).join(',')}]`;
		}
		if (typeof value === 'object') {
			const entries = Object.entries(value)
				.sort(([a], [b]) => a.localeCompare(b))
				.map(([key, item]) => `${JSON.stringify(key)}:${this.write(item)}`);
			return `{${entries.join(',')}}`;
		}
		return JSON.stringify(value);
	}
}
