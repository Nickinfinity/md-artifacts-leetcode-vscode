import type { CanonicalJson } from '../shared/canonical-json.js';
import type { TestCase, TestResult } from '../types/leetcode.types.js';
import type { CaseOutcome } from './sentinel-protocol.js';

/**
 * Why a run gave no outcome for a case.
 *
 * Pattern: DTO
 *
 * @example
 * const failure: RunFailure = { timedOut: true, message: 'timeout' };
 */
export interface RunFailure {
	/** The suite ran out of its time. */
	readonly timedOut: boolean;
	/** `timeout`, else the standard error or the error of the process. */
	readonly message: string;
}

/**
 * Turns the outcomes of a program and the way it ended into one result per case. A case without an
 * outcome fails; it never disappears.
 *
 * Pattern: Builder
 *
 * @example
 * new SuiteResults(new CanonicalJson()).collect(tests, outcomes, null);
 */
export class SuiteResults {
	/**
	 * Takes the writer of expected values.
	 * @param canonical - Writes the expected value as a driver writes the actual one.
	 * @example
	 * new SuiteResults(new CanonicalJson());
	 */
	constructor(private readonly canonical: CanonicalJson) {}

	/**
	 * Joins the cases with what was printed.
	 * @param tests - The suite, in order.
	 * @param outcomes - What was printed, possibly for fewer cases.
	 * @param failure - How the process ended, or `null` when it ended well.
	 * @returns One result per case; a case without an outcome carries the failure.
	 * @example
	 * results.collect(tests, [{ index: 0, actual: '1', ms: 2 }], { timedOut: true, message: 'timeout' });
	 */
	collect(tests: readonly TestCase[], outcomes: readonly CaseOutcome[], failure: RunFailure | null): TestResult[] {
		const byIndex = new Map(outcomes.map(outcome => [outcome.index, outcome]));
		return tests.map((testCase, i) => {
			const outcome = byIndex.get(i);
			if (!outcome) { return this.error(i, testCase, failure ? failure.message : 'no output'); }
			if (outcome.error !== undefined) {
				return { ...this.error(i, testCase, outcome.error), duration: outcome.ms };
			}
			const actual = outcome.actual ?? '';
			return {
				index: i,
				passed: actual === this.canonical.write(testCase.expected),
				input: testCase.input,
				expected: testCase.expected,
				actual,
				duration: outcome.ms,
			};
		});
	}

	/**
	 * Builds the result of a case that failed without a value.
	 * @param index - Position of the case.
	 * @param testCase - Its input and expected value are shown.
	 * @param message - What to show.
	 * @returns A failed result.
	 * @example
	 * results.error(0, testCase, 'timeout');
	 */
	error(index: number, testCase: TestCase, message: string): TestResult {
		return {
			index,
			passed: false,
			input: testCase.input,
			expected: testCase.expected,
			actual: '',
			duration: 0,
			error: message,
		};
	}

	/**
	 * A child that ignores `SIGTERM` and is then killed may carry only the signal, so both are asked.
	 *
	 * @param error - The rejected error of the process.
	 * @returns Whether it was killed and did not end by itself.
	 * @example
	 * results.timedOut({ killed: true }); // true
	 */
	timedOut(error: { killed?: boolean; signal?: NodeJS.Signals | null }): boolean {
		return Boolean(error.killed) || error.signal === 'SIGTERM';
	}

	/**
	 * The text of every case when the build step fails. A killed compiler mostly writes nothing, and
	 * "unknown failure" would send the solver looking for a mistake that is not there.
	 *
	 * @param error - The rejected error of the build.
	 * @returns One sentence.
	 * @example
	 * results.compileFailure({ killed: true }); // 'compilation timed out'
	 */
	compileFailure(error: { killed?: boolean; signal?: NodeJS.Signals | null; stderr?: string; message?: string }): string {
		if (this.timedOut(error)) { return 'compilation timed out'; }
		const detail = (error.stderr ?? error.message ?? '').trim();
		return `compilation error: ${detail || 'unknown failure'}`;
	}
}
