import { TypeSyntax } from '../type-syntax.js';

/**
 * Rust type names.
 *
 * Pattern: Template Method (concrete)
 *
 * @example
 * new RustSyntax().write('float'); // → 'f64'
 */
export class RustSyntax extends TypeSyntax {
	protected readonly primitives = { int: 'i32', float: 'f64', string: 'String', bool: 'bool' };
	/** @inheritdoc */
	protected list(item: string): string { return `Vec<${item}>`; }
	/** @inheritdoc */
	protected map(key: string, value: string): string { return `HashMap<${key}, ${value}>`; }
}
