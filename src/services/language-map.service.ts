import { LANGUAGE_TABLES, LanguageCatalog } from 'md-artifacts-client-lib-ts/core';
import { ExerciseLanguages } from '../languages/exercise-languages.js';

const languages = new ExerciseLanguages(new LanguageCatalog(LANGUAGE_TABLES));

/**
 * `ExerciseLanguages.resolve` for the callers that still take a function.
 *
 * @param fenceLang - Fence info-string or language heading, in any case.
 * @returns The `languageId`; `plaintext` for an empty name.
 *
 * @example
 * resolveLangId('py'); // → 'python'
 */
export function resolveLangId(fenceLang: string): string { return languages.resolve(fenceLang); }

/**
 * `ExerciseLanguages.runnable` for the callers that still take a function.
 *
 * @param langId - An id that went through `resolveLangId`.
 * @returns The language it runs as, or the same id.
 *
 * @example
 * runnableLangId('typescriptreact'); // → 'typescript'
 */
export function runnableLangId(langId: string): string { return languages.runnable(langId); }

/**
 * `ExerciseLanguages.extension` for the callers that still take a function.
 *
 * @param langId - An id that went through `resolveLangId`.
 * @returns The extension without a dot.
 *
 * @example
 * extForLang('javascript'); // → 'js'
 */
export function extForLang(langId: string): string { return languages.extension(langId); }
