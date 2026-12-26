import { UntrustedText } from '../shared/untrusted-text.js';

/**
 * `UntrustedText.line` for the callers that still take a function.
 *
 * @param value - Untrusted text.
 * @returns One clean line of at most 200 characters.
 *
 * @example
 * sanitizeUntrustedText('a\nb'); // → 'ab'
 */
export function sanitizeUntrustedText(value: string): string { return new UntrustedText().line(value); }

/**
 * `UntrustedText.output` for the callers that still take a function.
 *
 * @param value - Untrusted output of a program.
 * @returns The clean text of at most 4000 characters, its lines kept.
 *
 * @example
 * sanitizeChildOutput('a\r\nb'); // → 'a\nb'
 */
export function sanitizeChildOutput(value: string): string { return new UntrustedText().output(value); }
