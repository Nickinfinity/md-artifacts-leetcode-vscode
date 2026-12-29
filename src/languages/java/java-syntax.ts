import { TypeSyntax } from '../type-syntax.js';

/**
 * Java primitive → boxed type, for the inside of a generic `Map<…>`.
 */
const BOXED: Readonly<Record<string, string>> = {
	int: 'Integer', boolean: 'Boolean', double: 'Double', float: 'Float', char: 'Character', long: 'Long',
};

/**
 * Java type names.
 *
 * Pattern: Template Method (concrete)
 *
 * @example
 * new JavaSyntax().write('int[][]'); // → 'int[][]'
 */
export class JavaSyntax extends TypeSyntax {
	protected readonly primitives = { int: 'int', float: 'double', string: 'String', bool: 'boolean' };
	/** @inheritdoc */
	protected list(item: string): string { return `${item}[]`; }
	/** @inheritdoc */
	protected map(key: string, value: string): string { return `Map<${this.boxed(key)}, ${this.boxed(value)}>`; }
	/**
	 * Boxes a primitive, which a generic type cannot hold.
	 *
	 * @param type - A Java type name.
	 * @returns The boxed name, or the type as it is.
	 *
	 * @example
	 * this.boxed('int'); // → 'Integer'
	 */
	private boxed(type: string): string { return Object.hasOwn(BOXED, type) ? BOXED[type] : type; }
}
