import { buildQuickPickItems, type QuickPickEntry } from '../src/commands/quickpick-item.helpers.js';
import type { LeetCodeDifficulty, LeetCodeStatus, ParsedLeetCode } from '../src/types/leetcode.types.js';
import { ExerciseBuilder } from './support/exercise-builder.js';
import { Golden } from './support/golden.js';

const golden = new Golden('picker');
const STATUSES: readonly LeetCodeStatus[] = ['solved', 'attempted', 'unsolved'];
const DIFFICULTIES: readonly LeetCodeDifficulty[] = ['hard', 'medium', 'easy'];

/**
 * Turns exercises into picker rows and compares them with a stored JSON file.
 *
 * Pattern: Facade
 *
 * @example
 * PickerRows.matches('rows.json', [PickerRows.entry('a.md', { title: 'A' })]);
 */
class PickerRows {
	/**
	 * @param fileName - Source file of the row.
	 * @param fields   - Fields that differ from the default exercise.
	 * @returns One picker entry.
	 *
	 * @example
	 * PickerRows.entry('a.md', { status: 'solved' });
	 */
	static entry(fileName: string, fields: Partial<ParsedLeetCode>): QuickPickEntry {
		return { fileName, parsed: new ExerciseBuilder(fields).build() };
	}

	/**
	 * @param goldenName - File under `test/snapshots/picker/`.
	 * @param entries    - What the picker gets.
	 * @returns Nothing; it throws on a difference.
	 *
	 * @example
	 * PickerRows.matches('rows.json', entries);
	 */
	static matches(goldenName: string, entries: QuickPickEntry[]): void {
		golden.matches(goldenName, `${JSON.stringify(buildQuickPickItems(entries), null, '\t')}\n`);
	}
}

suite('picker rows golden', () => {
	test('golden: rows for each status and difficulty', () => {
		PickerRows.matches('status-difficulty.json', STATUSES.flatMap(status => DIFFICULTIES.map(difficulty =>
			PickerRows.entry(`${status}-${difficulty}.md`, { title: `${status} ${difficulty}`, status, difficulty }))));
	});

	test('golden: rows with and without algorithm and tags', () => {
		PickerRows.matches('algorithm-tags.json', [
			PickerRows.entry('both.md', { title: 'Both', algorithm: 'two-pointer', tags: ['array', 'hash-map'] }),
			PickerRows.entry('algorithm.md', { title: 'Algorithm only', algorithm: 'dp' }),
			PickerRows.entry('tags.md', { title: 'Tags only', tags: ['string'] }),
			PickerRows.entry('neither.md', { title: 'Neither' }),
		]);
	});

	test('golden: a note without frontmatter', () => {
		// Written by hand, not parsed: the parser goes away before this suite does.
		PickerRows.matches('no-frontmatter.json', [
			{ fileName: 'plain.md', parsed: { title: '', difficulty: 'easy', status: 'unsolved', tags: [] } },
		]);
	});
});
