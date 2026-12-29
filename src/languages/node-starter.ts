import type { FunctionSignature } from '../exercise/function-signature.js';
import { SOLUTION_MARKER } from '../types/constants.js';
import { StarterTemplate } from './starter-template.js';

/**
 * The `readline` program that JavaScript and TypeScript share.
 *
 * Pattern: Template Method
 *
 * @example
 * new JavaScriptStarter().write(signature);
 */
export abstract class NodeStarter extends StarterTemplate {
	/**
	 * The type written after the name of the array of lines.
	 */
	protected abstract readonly linesType: string;
	/**
	 * The parameter of the line listener.
	 */
	protected abstract readonly lineParameter: string;
	/**
	 * Writes it in the language.
	 *
	 * @param signature - The asked function.
	 * @returns The program, holding one `<<SOLUTION>>` marker.
	 *
	 * @example
	 * new JavaScriptStarter().write(signature); // → "const readline = require('readline');\n…"
	 */
	write(signature: FunctionSignature): string {
		return [
			"const readline = require('readline');",
			"const rl = readline.createInterface({ input: process.stdin });",
			'',
			`${this.head(signature)} {`,
			`\t${SOLUTION_MARKER}`,
			'}',
			'',
			`const lines${this.linesType} = [];`,
			`rl.on('line', (${this.lineParameter}) => lines.push(l));`,
			"rl.on('close', () => {",
			`\tconst result = ${signature.name}(${signature.names});`,
			'\tprocess.stdout.write(String(result));',
			'});',
			'',
		].join('\n');
	}
	/**
	 * Writes the declaration line.
	 *
	 * @param signature - The asked function.
	 * @returns The declaration line, without its brace.
	 *
	 * @example
	 * this.head(signature); // → 'function twoSum(nums, target)'
	 */
	protected abstract head(signature: FunctionSignature): string;
}
