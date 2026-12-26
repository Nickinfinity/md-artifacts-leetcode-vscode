import type * as vscode from 'vscode';
import type { FolderPrompt } from './folder-prompt.js';

/**
 * `FolderPrompt` over the open dialog of VS Code.
 *
 * Pattern: Adapter
 *
 * @example
 * const folders: FolderPrompt = new VsFolderPrompt(vscode.window);
 */
export class VsFolderPrompt implements FolderPrompt {
	/**
	 * Takes the part of VS Code it calls.
	 *
	 * @param window - Shows the dialog.
	 * @example
	 * new VsFolderPrompt(vscode.window);
	 */
	constructor(private readonly window: Pick<typeof vscode.window, 'showOpenDialog'>) {}

	/** @inheritdoc */
	async ask(openLabel: string): Promise<string | undefined> {
		const picked = await this.window.showOpenDialog({
			canSelectFiles: false, canSelectFolders: true, canSelectMany: false, openLabel,
		});
		return picked?.[0]?.fsPath;
	}
}
