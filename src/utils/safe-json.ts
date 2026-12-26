import { SafeJson } from '../shared/safe-json.js';

/**
 * `SafeJson.parse` for the callers that still take a function.
 *
 * @typeParam T - The shape the caller expects and has to check.
 * @param text - Candidate JSON.
 * @returns The parsed value, or `null` when the text is not valid JSON.
 *
 * @example
 * safeJsonParse('{ truncated'); // → null
 */
export function safeJsonParse<T = unknown>(text: string): T | null { return new SafeJson().parse<T>(text); }
