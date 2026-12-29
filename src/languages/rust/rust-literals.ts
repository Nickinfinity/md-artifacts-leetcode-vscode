import { LiteralWriter } from '../literal-writer.js';

/**
 * Single-character escapes `rustc` wants as written here; they cannot be taken from those of JSON.
 */
const RUST_CHAR_ESCAPES: Record<string, string> = {
	'\\': String.raw`\\`,
	'"': String.raw`\"`,
	'\n': String.raw`\n`,
	'\r': String.raw`\r`,
	'\t': String.raw`\t`,
	'\0': String.raw`\0`,
};
/**
 * Start of the `\u{…}` code point escape, apart so that the string below stays one template.
 */
const RUST_UNICODE_ESCAPE_PREFIX = String.raw`\u{`;

/**
 * Rust literals. A string is an owned `String`; a `&str` parameter fails when it compiles, with a
 * message that names the mismatch.
 *
 * Pattern: Template Method (concrete)
 *
 * @example
 * new RustLiterals().write('hi'); // → 'String::from("hi")'
 */
export class RustLiterals extends LiteralWriter {
	/** @inheritdoc */
	protected nothing(): string { return 'None'; }
	/** @inheritdoc */
	protected override text(value: string): string { return `String::from("${this.escaped(value)}")`; }
	/**
	 * `vec![]` cannot infer a type for an empty list on its own; passing the declared type down would be
	 * the way out.
	 *
	 * @param _items  - Not read.
	 * @param written - The elements as literals.
	 * @returns The `vec!` literal.
	 *
	 * @inheritdoc
	 *
	 * @example
	 * this.list([1, 2], '1, 2'); // → 'vec![1, 2]'
	 */
	protected override list(_items: readonly unknown[], written: string): string { return `vec![${written}]`; }
	/** @inheritdoc */
	protected override record(entries: readonly (readonly [string, string])[]): string {
		const pairs = entries.map(([key, value]) => `(${key}, ${value})`).join(', ');
		return `HashMap::from([${pairs}])`;
	}
	/**
	 * The body of a Rust `"…"` literal, built one character at a time. Never a regular expression over the
	 * output of `JSON.stringify`: JSON writes `\b` and `\f`, which Rust does not know, and a backslash
	 * followed by the letter b ends in the same two characters as the backspace escape.
	 *
	 * @param value - The raw string.
	 * @returns The literal body, without quotes.
	 *
	 * @example
	 * this.escaped('a\tb'); // → 'a\\tb'
	 */
	private escaped(value: string): string {
		let out = '';
		for (const ch of value) {
			const known = RUST_CHAR_ESCAPES[ch];
			if (known !== undefined) {
				out += known;
				continue;
			}
			const code = ch.codePointAt(0) ?? 0;
			out += code < 0x20 || code === 0x7f ? `${RUST_UNICODE_ESCAPE_PREFIX}${code.toString(16)}}` : ch;
		}
		return out;
	}
}
