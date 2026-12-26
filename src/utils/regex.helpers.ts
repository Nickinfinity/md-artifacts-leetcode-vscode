import { LiteralPattern } from '../shared/literal-pattern.js';

/**
 * `LiteralPattern.escape` for the callers that still take a function.
 *
 * @param literal - The text to match.
 * @returns The source for `new RegExp(…)`.
 *
 * @example
 * new RegExp(escapeRe('a.b(c)')).test('axb(c)'); // → false
 */
export function escapeRe(literal: string): string { return new LiteralPattern().escape(literal); }
