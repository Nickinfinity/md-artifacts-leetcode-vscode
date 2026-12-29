import { FunctionSignature } from '../../exercise/function-signature.js';
import type { LanguageRegistry } from '../../languages/language-registry.js';
import type { LiteralPattern } from '../../shared/literal-pattern.js';
import { SOLUTION_MARKER } from '../../types/constants.js';
import type { ParsedLeetCode } from '../../types/leetcode.types.js';

/**
 * Turns what the solver wrote into a declaration of the asked function, which is what a driver calls.
 * The result is never a program that reads stdin: a driver gives its arguments as literals.
 *
 * Pattern: Builder
 *
 * @example
 * new CandidateBuilder(languages, new LiteralPattern()).build(parsed, 'javascript', 'return a + b;');
 * // → 'function add(a, b) {\n\treturn a + b;\n}'
 */
export class CandidateBuilder {
	/**
	 * Takes what declares and what finds a declaration.
	 *
	 * @param languages - Declares a bare body.
	 * @param pattern   - Escapes the function name.
	 *
	 * @example
	 * new CandidateBuilder(languages, new LiteralPattern());
	 */
	constructor(private readonly languages: LanguageRegistry, private readonly pattern: LiteralPattern) {}
	/**
	 * Three shapes arrive: a wrapper with the `<<SOLUTION>>` marker, which loses the marker; code that
	 * declares the function, used as it is; a bare body, which gets a declaration.
	 *
	 * @param parsed   - The exercise.
	 * @param language - Canonical `languageId`.
	 * @param code     - The candidate.
	 * @returns Source that declares the asked function; the body as it is for a language without support.
	 *
	 * @example
	 * candidates.build(parsed, 'python', 'return a + b');
	 */
	build(parsed: ParsedLeetCode, language: string, code: string): string {
		if (code.includes(SOLUTION_MARKER)) { return code.replace(SOLUTION_MARKER, ''); }
		const signature = new FunctionSignature(parsed, language);
		if (this.declares(code, signature.name)) { return code; }
		return this.languages.find(language)?.starter.declare(signature, code) ?? code;
	}
	/**
	 * A call of the name counts too: a body with a recursive call would be wrong to wrap.
	 *
	 * @param code - The candidate.
	 * @param name - The asked function; an empty one is declared by nothing.
	 * @returns Whether the name stands before a `(`.
	 *
	 * @example
	 * this.declares('function twoSum(a) {}', 'twoSum'); // → true
	 */
	private declares(code: string, name: string): boolean {
		return name !== '' && new RegExp(String.raw`\b${this.pattern.escape(name)}\s*\(`).test(code);
	}
}
