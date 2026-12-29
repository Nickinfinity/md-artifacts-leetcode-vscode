import type { LibEcosystem } from '../types/languages.js';

/**
 * The fields that every accepted library has. Each registry adds its own, in a file beside its
 * grammar, so a maven coordinate cannot reach the pip installer without the compiler saying so.
 *
 * Pattern: DTO
 *
 * @example
 * const spec: ParsedLibSpec = { ecosystem: 'pnpm' };
 */
export interface ParsedLibSpec {
	readonly ecosystem: LibEcosystem;
}

/**
 * One checked text: its fields, or a sentence that a warning can show the author as it is.
 *
 * Pattern: DTO
 *
 * @example
 * const refused: LibSpecParse = { ok: false, reason: "'..' contains a parent-directory segment" };
 */
export type LibSpecParse<S extends ParsedLibSpec = ParsedLibSpec> =
	| { readonly ok: true; readonly spec: S }
	| { readonly ok: false; readonly reason: string };

/**
 * Says whether a text names a library of one registry, and splits it into fields. It is the trust
 * boundary between a note and a package manager: nothing behind it checks again.
 *
 * Pattern: Specification
 *
 * @example
 * const parsed = grammar.parse('serde@^1+derive');
 */
export interface LibSpecGrammar<S extends ParsedLibSpec = ParsedLibSpec> {
	/**
	 * Accepts or refuses one text.
	 * @param raw - One entry exactly as written in `libs:`, untrusted.
	 * @returns The fields, or the reason it is refused.
	 * @example
	 * grammar.parse('--target=/etc'); // { ok: false, reason: "'--target=/etc' is not …" }
	 */
	parse(raw: string): LibSpecParse<S>;
}
