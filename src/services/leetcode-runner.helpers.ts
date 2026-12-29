import type { CaseOutcome } from '../grading/sentinel-protocol.js';
import { SuiteResults, type RunFailure } from '../grading/suite-results.js';
import { CanonicalJson } from '../shared/canonical-json.js';
import type { TestCase, TestResult } from '../types/leetcode.types.js';

const results = new SuiteResults(new CanonicalJson());

/**
 * `SuiteResults.collect` for the callers that still take a function.
 *
 * @param tests - The suite.
 * @param outcomes - What was printed.
 * @param failure - How the process ended.
 * @returns One result per case.
 *
 * @example
 * collectResults(tests, outcomes, null);
 */
export function collectResults(tests: TestCase[], outcomes: CaseOutcome[], failure: RunFailure | null): TestResult[] {
	return results.collect(tests, outcomes, failure);
}

/**
 * `SuiteResults.error` for the callers that still take a function.
 *
 * @param index - Position of the case.
 * @param testCase - The case.
 * @param message - What to show.
 * @returns A failed result.
 *
 * @example
 * errorResult(0, testCase, 'timeout');
 */
export function errorResult(index: number, testCase: TestCase, message: string): TestResult {
	return results.error(index, testCase, message);
}

/**
 * `SuiteResults.timedOut` for the callers that still take a function.
 *
 * @param error - The error of a process.
 * @returns Whether it was killed.
 *
 * @example
 * timedOut({ killed: true });
 */
export function timedOut(error: { killed?: boolean; signal?: NodeJS.Signals | null }): boolean {
	return results.timedOut(error);
}

/**
 * `SuiteResults.compileFailure` for the callers that still take a function.
 *
 * @param error - The error of a build.
 * @returns One sentence.
 *
 * @example
 * compileFailure({ killed: true });
 */
export function compileFailure(
	error: { killed?: boolean; signal?: NodeJS.Signals | null; stderr?: string; message?: string },
): string {
	return results.compileFailure(error);
}
