import type { FunctionSignature } from '../../exercise/function-signature.js';
import { SOLUTION_MARKER } from '../../types/constants.js';
import { StarterTemplate } from '../starter-template.js';

/**
 * Python starter code. A `def` and an `input()` block.
 *
 * Pattern: Template Method (concrete)
 *
 * @example
 * support.starter.write(new FunctionSignature(parsed, 'python'));
 */
export class PythonStarter extends StarterTemplate {
	/** @inheritdoc */
	write({ name: fn, names: params, params: declared }: FunctionSignature): string {
		const reads = declared.map(pa => `\t${pa.name} = input()`).join('\n');
		return [
			`def ${fn}(${params}):`,
			`\t${SOLUTION_MARKER}`,
			'',
			'if __name__ == "__main__":',
			reads || '\tpass',
			`\tprint(${fn}(${params}))`,
			'',
		].join('\n');
	}
	/** @inheritdoc */
	override declare({ name, names }: FunctionSignature, body: string): string {
		const indented = body.split('\n').map(line => `\t${line}`).join('\n');
		return `def ${name}(${names}):\n${indented}`;
	}
}
