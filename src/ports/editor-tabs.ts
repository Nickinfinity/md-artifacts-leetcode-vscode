/**
 * Opens, reads, saves, closes and watches text editors. Every path is absolute.
 *
 * Pattern: Adapter (target)
 *
 * @example
 * await tabs.open('/attempts/two-sum.py', 'python');
 */
export interface EditorTabs {
	/**
	 * Shows a file in the first column, in a tab that stays.
	 *
	 * @param file - The file; it must exist.
	 * @param languageId - The VS Code language of the tab; one that VS Code does not know is ignored.
	 * @returns Resolves when the tab is shown; rejects when the file cannot be opened.
	 * @example
	 * await tabs.open('/attempts/two-sum.py', 'python');
	 */
	open(file: string, languageId: string): Promise<void>;

	/**
	 * Reads the live text of a file, unsaved edits included.
	 *
	 * @param file - The file.
	 * @returns The text, or `undefined` when VS Code does not hold the file; read it from the disk then.
	 * @example
	 * const code = tabs.textOf(file) ?? await files.read(file);
	 */
	textOf(file: string): string | undefined;

	/**
	 * Says whether a file has a tab, in any column.
	 *
	 * @param file - The file.
	 * @returns `true` when at least one tab shows it.
	 * @example
	 * tabs.isOpen('/attempts/two-sum.py');
	 */
	isOpen(file: string): boolean;

	/**
	 * Saves every file with unsaved edits below a folder.
	 *
	 * @param folder - The folder; a sibling whose name starts the same is left alone.
	 * @returns Resolves when all of them are saved.
	 * @example
	 * await tabs.saveWithin('/attempts/project_shop_1');
	 */
	saveWithin(folder: string): Promise<void>;

	/**
	 * Closes the tabs of a file. VS Code asks the user first when it has unsaved edits.
	 *
	 * @param file - The file; without a tab nothing happens.
	 * @returns Resolves when VS Code has closed them, or the user refused.
	 * @example
	 * await tabs.close('/attempts/two-sum.py');
	 */
	close(file: string): Promise<void>;

	/**
	 * Closes the tabs of every file below a folder, as `close` does.
	 *
	 * @param folder - The folder; a sibling whose name starts the same is left alone.
	 * @returns Resolves when VS Code has closed them, or the user refused.
	 * @example
	 * await tabs.closeWithin('/attempts/project_shop_1');
	 */
	closeWithin(folder: string): Promise<void>;

	/**
	 * Listens for tabs that open, close or change.
	 *
	 * @param listener - Called after each change; ask `isOpen` for the new state.
	 * @returns The subscription; dispose it to stop.
	 * @example
	 * const watching = tabs.onChange(() => refresh());
	 */
	onChange(listener: () => void): { dispose(): void };
}
