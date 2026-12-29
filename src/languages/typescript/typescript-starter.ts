import type { FunctionSignature } from '../../exercise/function-signature.js';
import { NodeStarter } from '../node-starter.js';
import type { TypeSyntax } from '../type-syntax.js';

/**
 * TypeScript starter code. The shared Node program with a typed signature, the reason to choose TypeScript.
 *
 * Pattern: Template Method (concrete)
 *
 * @example
 * support.starter.write(new FunctionSignature(parsed, 'typescript'));
 */
export class TypeScriptStarter extends NodeStarter {
	protected readonly linesType = ': string[]';
	protected readonly lineParameter = 'l: string';
	/**
	 * Takes the type names of the signature.
	 *
	 * @param types - TypeScript type names.
	 *
	 * @example
	 * new TypeScriptStarter(new TypeScriptSyntax());
	 */
	constructor(private readonly types: TypeSyntax) { super(); }
	/** @inheritdoc */
	protected head({ name, params, returns }: FunctionSignature): string {
		const typed = params.map(param => `${param.name}: ${this.types.write(param.type)}`).join(', ');
		return `function ${name}(${typed}): ${this.types.write(returns)}`;
	}
}
