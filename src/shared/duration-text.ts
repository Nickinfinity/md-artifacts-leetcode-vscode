/**
 * A duration in whole minutes and the seconds that remain.
 *
 * Pattern: DTO
 *
 * @example
 * const split: MinSec = { minutes: 1, seconds: 5 };
 */
export interface MinSec {
	/** Whole minutes. */
	readonly minutes: number;
	/** Remaining seconds, `0` to `59`. */
	readonly seconds: number;
}

/**
 * Writes a duration as a clock (`01:05`) or as a stamp (`1m5s`). A clock rounds a part of a second
 * up, so that it never shows `00:00` too early; a stamp counts only the seconds that have passed.
 *
 * Pattern: Facade
 *
 * @example
 * const duration = new DurationText();
 */
export class DurationText {
	/**
	 * Splits milliseconds into minutes and seconds.
	 *
	 * @param ms - Milliseconds, zero or more.
	 * @param round - `'ceil'` rounds a part of a second up, `'floor'` drops it.
	 * @returns The minutes and seconds.
	 *
	 * @example
	 * duration.split(65_000);      // → { minutes: 1, seconds: 5 }
	 * duration.split(500, 'ceil'); // → { minutes: 0, seconds: 1 }
	 */
	split(ms: number, round: 'floor' | 'ceil' = 'floor'): MinSec {
		const total = Math[round](ms / 1000);
		return { minutes: Math.floor(total / 60), seconds: total % 60 };
	}

	/**
	 * Writes the `MM:SS` of the status bar and the page header.
	 *
	 * @param ms - Milliseconds, zero or more.
	 * @returns Two digits each; an hour or more keeps counting in minutes.
	 *
	 * @example
	 * duration.clock(65_000); // → '01:05'
	 */
	clock(ms: number): string {
		const { minutes, seconds } = this.split(ms, 'ceil');
		return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
	}

	/**
	 * Writes the `XmYs` that is stored with a solution.
	 *
	 * @param ms - Milliseconds, zero or more.
	 * @returns The stamp.
	 *
	 * @example
	 * duration.stamp(192_000); // → '3m12s'
	 */
	stamp(ms: number): string {
		const { minutes, seconds } = this.split(ms);
		return `${minutes}m${seconds}s`;
	}
}
