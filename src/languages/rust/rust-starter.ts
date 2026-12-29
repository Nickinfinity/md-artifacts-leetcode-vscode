import type { FunctionSignature } from '../../exercise/function-signature.js';
import { SOLUTION_MARKER } from '../../types/constants.js';
import { StarterTemplate } from '../starter-template.js';
import type { TypeSyntax } from '../type-syntax.js';

/**
 * Rust starter code. A bare `fn` with a typed signature and a stdin stub; it has to compile, not to read.
 *
 * Pattern: Template Method (concrete)
 *
 * @example
 * support.starter.write(new FunctionSignature(parsed, 'rust'));
 */
export class RustStarter extends StarterTemplate {
	/**
	 * Takes the type names of the signature.
	 *
	 * @param types - Rust type names.
	 *
	 * @example
	 * new RustStarter(new RustSyntax());
	 */
	constructor(private readonly types: TypeSyntax) { super(); }
	/** @inheritdoc */
	write(signature: FunctionSignature): string {
		const { name: fn, params: declared } = signature;
		const ret = this.types.write(signature.returns);
		const params = declared.map(pa => `${pa.name}: ${this.types.write(pa.type)}`).join(', ');
		const readers = declared.map(pa => `\t// read ${pa.name} from stdin`).join('\n');
		return [
			`fn ${fn}(${params}) -> ${ret} {`,
			`\t${SOLUTION_MARKER}`,
			'}',
			'',
			'fn main() {',
			'\tlet mut input = String::new();',
			'\tstd::io::stdin().read_line(&mut input).unwrap();',
			readers,
			'\tprint!("");',
			'}',
			'',
		].join('\n');
	}
}
