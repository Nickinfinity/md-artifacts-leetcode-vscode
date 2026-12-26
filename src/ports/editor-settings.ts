/**
 * Reads and writes one VS Code setting at user scope.
 *
 * Pattern: Adapter (target)
 *
 * @example
 * const before = settings.userValue('editor.quickSuggestions');
 */
export interface EditorSettings {
	/**
	 * Reads what the user set, defaults and workspace values left out.
	 *
	 * @param key - The full name of the setting.
	 * @returns The value, or `undefined` when the user set none.
	 * @example
	 * settings.userValue('editor.inlineSuggest.enabled');
	 */
	userValue(key: string): unknown;

	/**
	 * Writes the user's value.
	 *
	 * @param key - The full name of the setting.
	 * @param value - The new value; `undefined` removes the user's value.
	 * @returns Resolves when written; rejects for a setting that VS Code does not know.
	 * @example
	 * await settings.set('editor.inlineSuggest.enabled', false);
	 */
	set(key: string, value: unknown): Promise<void>;
}
