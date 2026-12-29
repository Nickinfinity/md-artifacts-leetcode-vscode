import type { LanguageSupport } from './language-support.js';

/**
 * The languages that can write literals and starter code, found by id.
 *
 * Pattern: Registry
 *
 * @example
 * new LanguageRegistry([new JavaSupport()]).find('java');
 */
export class LanguageRegistry {
	/**
	 * Keeps the supports in the order given.
	 *
	 * @param all - One support per runnable language.
	 *
	 * @example
	 * new LanguageRegistry([new JavaSupport(), new PythonSupport()]);
	 */
	constructor(readonly all: readonly LanguageSupport[]) {}
	/**
	 * Looks a language up.
	 *
	 * @param id - Canonical `languageId`; anything else finds nothing.
	 * @returns The support of the language, or `undefined`.
	 *
	 * @example
	 * registry.find('ruby'); // → undefined
	 */
	find(id: string): LanguageSupport | undefined { return this.all.find(language => language.id === id); }
}
