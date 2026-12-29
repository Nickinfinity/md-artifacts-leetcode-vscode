import { LiteralWriter } from '../literal-writer.js';
import type { TypeSyntax } from '../type-syntax.js';

/**
 * Java literals. A list is an array literal and has to name its element type.
 *
 * Pattern: Template Method (concrete)
 *
 * @example
 * new JavaLiterals(new JavaSyntax()).write([[1], [2]]); // → 'new int[][]{new int[]{1}, new int[]{2}}'
 */
export class JavaLiterals extends LiteralWriter {
	/**
	 * Takes the Java type names.
	 *
	 * @param types - Java type names, for the element type of an empty array.
	 *
	 * @example
	 * new JavaLiterals(new JavaSyntax());
	 */
	constructor(private readonly types: TypeSyntax) { super(); }
	/** @inheritdoc */
	protected nothing(value: null | undefined): string { return String(value); }
	/** @inheritdoc */
	protected override list(items: readonly unknown[], written: string, declaredType?: string): string {
		return `new ${this.elementType(items, declaredType)}[]{${written}}`;
	}
	/**
	 * The element type of an array literal, read from its contents. It recurses, so a matrix gives
	 * `int[]`; `new Object[]{…}` would not compile against an `int[][]` parameter. An empty array has
	 * nothing to read, so the declared type decides: "no items" is an ordinary case and `new Object[]{}`
	 * does not convert to `int[]`. Mixed contents give `Object`.
	 *
	 * @param items        - The elements.
	 * @param declaredType - The `params:` type, when one is known.
	 * @returns The Java type name.
	 *
	 * @example
	 * this.elementType([], 'int[][]'); // → 'int[]'
	 */
	private elementType(items: readonly unknown[], declaredType?: string): string {
		if (items.length === 0) { return declaredType?.endsWith('[]') ? this.types.write(declaredType.slice(0, -2)) : 'Object'; }
		if (items.every(item => Number.isInteger(item))) { return 'int'; }
		if (items.every(item => typeof item === 'number')) { return 'double'; }
		if (items.every(item => typeof item === 'string')) { return 'String'; }
		if (items.every(item => typeof item === 'boolean')) { return 'boolean'; }
		if (items.every(item => Array.isArray(item))) { return `${this.elementType(items[0])}[]`; }
		return 'Object';
	}
}
