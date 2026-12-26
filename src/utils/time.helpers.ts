import { DurationText } from '../shared/duration-text.js';

/**
 * `DurationText.clock` for the callers that still take a function.
 *
 * @param ms - Milliseconds, zero or more.
 * @returns `MM:SS`.
 *
 * @example
 * formatClock(65_000); // → '01:05'
 */
export function formatClock(ms: number): string { return new DurationText().clock(ms); }

/**
 * `DurationText.stamp` for the callers that still take a function.
 *
 * @param ms - Milliseconds, zero or more.
 * @returns `XmYs`.
 *
 * @example
 * formatDuration(192_000); // → '3m12s'
 */
export function formatDuration(ms: number): string { return new DurationText().stamp(ms); }
