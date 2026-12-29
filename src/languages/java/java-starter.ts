import type { FunctionSignature } from '../../exercise/function-signature.js';
import { SOLUTION_MARKER } from '../../types/constants.js';
import { StarterTemplate } from '../starter-template.js';
import type { TypeSyntax } from '../type-syntax.js';

/**
 * Java starter code. `class Main` with a `Scanner`.
 *
 * Pattern: Template Method (concrete)
 *
 * @example
 * support.starter.write(new FunctionSignature(parsed, 'java'));
 */
export class JavaStarter extends StarterTemplate {
	/**
	 * Takes the Java type names.
	 *
	 * @param types - Java type names.
	 *
	 * @example
	 * new JavaStarter(new JavaSyntax());
	 */
	constructor(private readonly types: TypeSyntax) { super(); }
	/** @inheritdoc */
	write(signature: FunctionSignature): string {
		const { name: fn, params: declared } = signature;
		const ret = this.types.write(signature.returns);
		const params = this.parameters(signature);
		const readers = declared.map(pa => `\t\t// read ${pa.name} from sc`).join('\n');
		return [
			'import java.util.*;',
			'',
			'class Main {',
			`\tpublic static ${ret} ${fn}(${params}) {`,
			`\t\t${SOLUTION_MARKER}`,
			'\t}',
			'',
			'\tpublic static void main(String[] args) {',
			'\t\tScanner sc = new Scanner(System.in);',
			readers,
			'\t\tSystem.out.print("");',
			'\t}',
			'}',
			'',
		].join('\n');
	}
	/** @inheritdoc */
	override declare(signature: FunctionSignature, body: string): string {
		return `\tpublic static ${this.types.write(signature.returns)} ${signature.name}(${this.parameters(signature)}) {\n\t\t${body}\n\t}`;
	}
	/**
	 * Writes the parameters as Java declares them.
	 *
	 * @param signature - The asked function.
	 * @returns The list between the parentheses.
	 *
	 * @example
	 * this.parameters(signature); // → 'int[] nums, int target'
	 */
	private parameters({ params }: FunctionSignature): string {
		return params.map(param => `${this.types.write(param.type)} ${param.name}`).join(', ');
	}
}
