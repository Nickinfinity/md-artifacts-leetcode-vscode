import type { ExerciseLanguages } from '../languages/exercise-languages.js';
import { isLangId, LANGUAGES, type LibEcosystem } from '../types/languages.js';
import type { Ecosystem } from './ecosystem.js';

/**
 * Finds the registry of an id or of a language. Its list is the only list of registries.
 *
 * Pattern: Registry
 *
 * @example
 * new EcosystemRegistry([new PipEcosystem(processes)], languages).forLanguage('py')?.id; // 'pip'
 */
export class EcosystemRegistry {
	/**
	 * Takes the registries and the reader of language names.
	 * @param all - The registries, in the order in which their variables are merged.
	 * @param languages - Reads the language names of a note.
	 * @example
	 * new EcosystemRegistry([pnpm, pip, cargo, maven], languages);
	 */
	constructor(readonly all: readonly Ecosystem[], private readonly languages: ExerciseLanguages) {}

	/**
	 * Finds a registry by its id.
	 * @param id - Id of a registry.
	 * @returns It, or `undefined` when this list has none.
	 * @example
	 * registry.get('cargo');
	 */
	get(id: LibEcosystem): Ecosystem | undefined {
		return this.all.find(ecosystem => ecosystem.id === id);
	}

	/**
	 * The name is untrusted text of a note. It is read as a fence name is (`py`), then folded onto
	 * the language it runs as (`tsx` to `typescript`): React libraries come from npm either way.
	 *
	 * @param name - A language as written in `libs:`.
	 * @returns Its registry, or `undefined` for a language that nothing installs.
	 * @example
	 * registry.forLanguage('typescriptreact')?.id; // 'pnpm'
	 */
	forLanguage(name: string): Ecosystem | undefined {
		const id = this.languages.runnable(this.languages.resolve(name));
		return isLangId(id) ? this.get(LANGUAGES[id].ecosystem) : undefined;
	}
}
