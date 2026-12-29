import { TypeSyntax } from '../type-syntax.js';

/**
 * TypeScript type names.
 *
 * Pattern: Template Method (concrete)
 *
 * @example
 * new TypeScriptSyntax().write('int[]'); // → 'number[]'
 */
export class TypeScriptSyntax extends TypeSyntax {
	protected readonly primitives = { int: 'number', float: 'number', string: 'string', bool: 'boolean' };
	/** @inheritdoc */
	protected list(item: string): string { return `${item}[]`; }
	/** @inheritdoc */
	protected map(key: string, value: string): string { return `Record<${key}, ${value}>`; }
}
