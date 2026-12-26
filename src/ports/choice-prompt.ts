/**
 * One row of a pick list. A caller adds fields of its own to know what was picked.
 *
 * Pattern: DTO
 *
 * @example
 * const row: ChoiceRow = { label: 'Two Sum', description: 'Easy' };
 */
export interface ChoiceRow {
	/** The text of the row; `$(name)` shows an icon. */
	readonly label: string;
	/** Text on the same line. */
	readonly description?: string;
	/** Text on a second line. */
	readonly detail?: string;
}

/**
 * What a pick list asks.
 *
 * Pattern: DTO
 *
 * @example
 * const question: ChoiceQuestion = { placeHolder: 'Pick a folder or a problem' };
 */
export interface ChoiceQuestion {
	readonly title?: string;
	readonly placeHolder?: string;
	/** Whether typing also filters by `description`. */
	readonly matchOnDescription?: boolean;
	/** Whether typing also filters by `detail`. */
	readonly matchOnDetail?: boolean;
}

/**
 * Lets the user pick one row.
 *
 * Pattern: Adapter (target)
 *
 * @example
 * const picked = await choice.ask(rows, { title: 'LeetCode artifacts' });
 */
export interface ChoicePrompt {
	/**
	 * Asks, and waits for the answer.
	 *
	 * @param rows - The caller's own rows, in the order to show.
	 * @param question - The question.
	 * @returns The picked row itself, or `undefined` when the list was dismissed.
	 * @example
	 * await choice.ask([{ label: 'Two Sum' }], {});
	 */
	ask<Row extends ChoiceRow>(rows: readonly Row[], question: ChoiceQuestion): Promise<Row | undefined>;
}
