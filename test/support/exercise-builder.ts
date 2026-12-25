import type { ParsedLeetCode } from '../../src/types/leetcode.types.js';

/**
 * Builds a parsed exercise for a test. The defaults are literals and not the parser's own, because
 * the parser goes away before the tests do.
 *
 * Pattern: Builder
 *
 * @example
 * new ExerciseBuilder({ status: 'solved' }).with({ tags: ['array'] }).build();
 */
export class ExerciseBuilder {
	private static readonly DEFAULTS: ParsedLeetCode = {
		title: 'Two Sum',
		leetcodeType: 'function',
		difficulty: 'easy',
		status: 'unsolved',
		tags: [],
		description: '',
		functionName: 'twoSum',
		params: [{ name: 'nums', type: 'int[]' }, { name: 'target', type: 'int' }],
		returns: 'int[]',
		examples: [],
		tests: [
			{ input: { nums: [2, 7], target: 9 }, expected: [0, 1] },
			{ input: { nums: [3, 2, 4], target: 6 }, expected: [1, 2] },
		],
		finalTests: [],
		test: { type: 'call', timeoutMs: 5000 },
		practice: { options: ['noCompletion', 'noAiAgents'], timeLimitMinutes: 0, locked: false },
		setups: [],
		solutions: [],
		attempts: [],
	};

	/**
	 * @param fields - Fields that differ from the default exercise.
	 *
	 * @example
	 * new ExerciseBuilder({ difficulty: 'hard' });
	 */
	constructor(private readonly fields: Partial<ParsedLeetCode> = {}) {}

	/**
	 * Adds fields; the builder it is called on stays as it is.
	 *
	 * @param fields - Fields that replace the earlier ones.
	 * @returns A new builder.
	 *
	 * @example
	 * base.with({ status: 'attempted' });
	 */
	with(fields: Partial<ParsedLeetCode>): ExerciseBuilder {
		return new ExerciseBuilder({ ...this.fields, ...fields });
	}

	/**
	 * Gives the exercise as a deep copy, so no two exercises share an array.
	 *
	 * @returns A fresh exercise.
	 *
	 * @example
	 * const parsed = new ExerciseBuilder().build();
	 */
	build(): ParsedLeetCode {
		return structuredClone({ ...ExerciseBuilder.DEFAULTS, ...this.fields });
	}
}
