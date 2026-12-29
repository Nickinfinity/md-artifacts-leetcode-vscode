import type { LibSpecGrammar, LibSpecParse, ParsedLibSpec } from './lib-spec-grammar.js';

/**
 * The frame of every grammar. No package name of any registry holds `..`, and a text with a separator
 * and `..` installs from a local path in more than one of them, so it is refused before a subclass
 * reads anything: the anchors of its patterns cannot express this.
 *
 * A subclass keeps each pattern anchored, opening with an alphanumeric class (so a leading `-` or `/`
 * never matches), with one quantifier over one class, which keeps a long text linear (`S8786`).
 *
 * Pattern: Template Method
 *
 * @example
 * class NameGrammar extends BoundedGrammar<PnpmLibSpec> { protected fields(raw: string) { … } }
 */
export abstract class BoundedGrammar<S extends ParsedLibSpec> implements LibSpecGrammar<S> {
	/**
	 * Refuses `..`, else reads the fields.
	 * @param raw - One entry, untrusted.
	 * @returns The fields, or the reason it is refused.
	 * @example
	 * grammar.parse('a/../../etc'); // refused
	 */
	parse(raw: string): LibSpecParse<S> {
		return raw.includes('..') ? this.refuse(raw, 'contains a parent-directory segment') : this.fields(raw);
	}

	/**
	 * Reads the fields of a text without `..`.
	 *
	 * @param raw - One entry, untrusted.
	 * @returns The fields, or the reason it is refused.
	 * @example
	 * this.fields('react@^19');
	 */
	protected abstract fields(raw: string): LibSpecParse<S>;

	/**
	 * Builds a refusal.
	 * @param raw - The refused text.
	 * @param why - The rest of the sentence.
	 * @returns The refusal, naming the text.
	 * @example
	 * this.refuse('x y', 'is not a plain package name');
	 */
	protected refuse(raw: string, why: string): { readonly ok: false; readonly reason: string } {
		return { ok: false, reason: `'${raw}' ${why}` };
	}
}
