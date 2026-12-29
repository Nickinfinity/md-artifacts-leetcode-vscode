import type { ParamDef, ParsedLeetCode } from '../types/leetcode.types.js';

/**
 * The function one language is asked for: its name, its parameters and its result. The name is the
 * `functions:` override of the language, else the name of the exercise. Code for a language reads the
 * name here, never `parsed.functionName`.
 *
 * Pattern: Value Object
 *
 * @example
 * new FunctionSignature(parsed, 'python').name; // → 'two_sum' with `functions: { python: two_sum }`
 */
export class FunctionSignature {
	readonly name: string;
	readonly params: readonly ParamDef[];
	readonly returns: string;
	/**
	 * Reads the signature one language is asked for.
	 *
	 * @param parsed   - The exercise.
	 * @param language - Canonical `languageId`.
	 *
	 * @example
	 * new FunctionSignature(parsed, 'java');
	 */
	constructor(parsed: ParsedLeetCode, language: string) {
		this.name = parsed.functions?.[language] ?? parsed.functionName;
		this.params = parsed.params;
		this.returns = parsed.returns;
	}
	/**
	 * The parameter names as an argument list.
	 *
	 * @returns Names joined by `, `.
	 *
	 * @example
	 * new FunctionSignature(parsed, 'java').names; // → 'nums, target'
	 */
	get names(): string { return this.params.map(param => param.name).join(', '); }
}
