import type { LangId } from '../../types/languages.js';
import type { KnownCalls } from './source-scanner.js';

/**
 * The calls known per language. Small on purpose: it only lowers the confidence where a loop count is
 * most often wrong. `satisfies` makes a new language without a row a compile error.
 */
export const KNOWN_CALLS = {
	java: { sorts: [/\bArrays\.sort\s*\(/, /\bCollections\.sort\s*\(/], unknownCost: [
		/\.contains\s*\(/, /\.indexOf\s*\(/, /\.replace\s*\(/,
		/String\.join\s*\(/, /Collections\.max\s*\(/, /Collections\.min\s*\(/,
	] },
	python: { sorts: [/\bsorted\s*\(/, /\.sort\s*\(/], unknownCost: [/\.index\s*\(/, /\.count\s*\(/, /\.join\s*\(/, /\bre\.\w+\s*\(/] },
	javascript: { sorts: [/\.sort\s*\(/], unknownCost: [/\.indexOf\s*\(/, /\.includes\s*\(/, /\.join\s*\(/, /\.splice\s*\(/, /\.replace\s*\(/] },
	rust: { sorts: [], unknownCost: [] },
	typescript: { sorts: [], unknownCost: [] },
} as const satisfies Record<LangId, KnownCalls>;
