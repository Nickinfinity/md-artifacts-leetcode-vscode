/**
 * The generic `map<K, V>` of an exercise.
 */
const MAP_RE = /^map<\s*([^,]+)\s*,\s*(.+?)\s*>$/;

/**
 * Writes a declared type (`int[]`, `map<string,int>`) in the words of a language. The walk through
 * arrays and maps is here; a language names its primitives, its list and its map. A name it does not
 * know (`void`, a custom type) passes through.
 *
 * Pattern: Template Method
 *
 * @example
 * new RustSyntax().write('int[]'); // → 'Vec<i32>'
 */
export abstract class TypeSyntax {
	/**
	 * Generic primitive → name in the language.
	 */
	protected abstract readonly primitives: Readonly<Record<string, string>>;
	/**
	 * Writes it in the language.
	 *
	 * @param type - The type as the exercise declares it.
	 * @returns The type in the language.
	 *
	 * @example
	 * new JavaSyntax().write('map<string,int>'); // → 'Map<String, Integer>'
	 */
	write(type: string): string {
		if (type.endsWith('[]')) { return this.list(this.write(type.slice(0, -2))); }
		const map = MAP_RE.exec(type);
		if (map) { return this.map(this.write(map[1].trim()), this.write(map[2].trim())); }
		return Object.hasOwn(this.primitives, type) ? this.primitives[type] : type;
	}
	/**
	 * Writes a list.
	 *
	 * @param item - The element type, already written.
	 * @returns The list type of the language.
	 *
	 * @example
	 * this.list('int'); // → 'int[]' in Java
	 */
	protected abstract list(item: string): string;
	/**
	 * Writes a map type.
	 *
	 * @param key   - The key type, already written.
	 * @param value - The value type, already written.
	 * @returns The map type of the language.
	 *
	 * @example
	 * this.map('String', 'i32'); // → 'HashMap<String, i32>' in Rust
	 */
	protected abstract map(key: string, value: string): string;
}
