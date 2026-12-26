/**
 * Lets the user pick a folder.
 *
 * Pattern: Adapter (target)
 *
 * @example
 * const vault = await folders.ask('Select Vault');
 */
export interface FolderPrompt {
	/**
	 * Asks, and waits for the answer.
	 *
	 * @param openLabel - The text of the button.
	 * @returns The absolute path of the folder, or `undefined` when the dialog was dismissed.
	 * @example
	 * await folders.ask('Select Vault');
	 */
	ask(openLabel: string): Promise<string | undefined>;
}
