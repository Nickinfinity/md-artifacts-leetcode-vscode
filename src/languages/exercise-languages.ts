import type { LanguageCatalog } from 'md-artifacts-client-lib-ts/core';
import { LANG_IDS, LANGUAGES } from '../types/languages.js';

/**
 * Languages that VS Code tells apart and that run as another one: a React file is bundled and run as
 * plain JavaScript or TypeScript.
 */
const DISPLAY_TO_RUNNABLE: Readonly<Record<string, string>> = {
	javascriptreact: 'javascript',
	typescriptreact: 'typescript',
};

/**
 * Answers what an exercise asks about a language: its id, the language it runs as, its file
 * extension. The names come from a note and are untrusted; no answer reaches through a prototype, so
 * `__proto__` is a language that nobody knows.
 *
 * Pattern: Adapter
 *
 * @example
 * const languages = new ExerciseLanguages(new LanguageCatalog(LANGUAGE_TABLES));
 */
export class ExerciseLanguages {
	/**
	 * Takes the names and extensions that all MD Artifacts extensions share.
	 *
	 * @param catalog - The catalog of the package.
	 *
	 * @example
	 * new ExerciseLanguages(new LanguageCatalog(LANGUAGE_TABLES));
	 */
	constructor(private readonly catalog: LanguageCatalog) {}

	/**
	 * Resolves the name on a fence or in a `## <Language>` heading to a VS Code `languageId`.
	 *
	 * @param name - The name, in any case.
	 * @returns The id; an unknown name in lower case; `plaintext` for an empty one.
	 *
	 * @example
	 * languages.resolve('JS');      // → 'javascript'
	 * languages.resolve('python3'); // → 'python', which the catalog does not know
	 */
	resolve(name: string): string {
		const key = name.trim();
		if (key === '') { return 'plaintext'; }
		const id = this.catalog.normalize(key);
		return LANG_IDS.find(lang => LANGUAGES[lang].aliases.includes(id)) ?? id;
	}

	/**
	 * Gives the language that a `languageId` is run and graded as.
	 *
	 * @param id - An id that went through `resolve`.
	 * @returns The runnable id; any other id as it came.
	 *
	 * @example
	 * languages.runnable('typescriptreact'); // → 'typescript'
	 */
	runnable(id: string): string {
		return Object.hasOwn(DISPLAY_TO_RUNNABLE, id) ? DISPLAY_TO_RUNNABLE[id] : id;
	}

	/**
	 * Gives the extension of a file in a language. It matters here: the file is on the disk before its
	 * tab opens, and language tools read the extension.
	 *
	 * @param id - An id that went through `resolve`.
	 * @returns The extension without a dot; the id itself when it can stand in a file name, else `txt`.
	 *
	 * @example
	 * languages.extension('csharp'); // → 'cs'
	 */
	extension(id: string): string {
		return this.catalog.extension(id);
	}
}
