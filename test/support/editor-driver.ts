import * as assert from 'node:assert';
import * as vscode from 'vscode';

/**
 * Uses the text editors of VS Code like a person: type without saving, look at the open tabs.
 *
 * Pattern: Facade
 *
 * @example
 * const document = await EditorDriver.type(file, 'exports.add = 1;\n');
 * assert.ok(document.isDirty);
 */
export class EditorDriver {
	/**
	 * Replaces the whole text of a file in its editor and does not save it.
	 *
	 * @param file - Absolute path.
	 * @param text - The new text; it must differ from the old one.
	 * @returns The unsaved document.
	 *
	 * @example
	 * await EditorDriver.type(attempt, solution);
	 */
	static async type(file: string, text: string): Promise<vscode.TextDocument> {
		const document = await vscode.workspace.openTextDocument(vscode.Uri.file(file));
		const edit = new vscode.WorkspaceEdit();
		edit.replace(document.uri, new vscode.Range(0, 0, document.lineCount, 0), text);
		assert.ok(await vscode.workspace.applyEdit(edit), `VS Code refused the edit of ${file}`);
		assert.ok(document.isDirty, `${file} has no unsaved text`);
		return document;
	}

	/**
	 * Lists the open text tabs.
	 *
	 * @returns Their absolute paths, in the order of the tabs.
	 *
	 * @example
	 * EditorDriver.tabs().length;
	 */
	static tabs(): string[] {
		return vscode.window.tabGroups.all.flatMap(group => group.tabs)
			.flatMap(tab => tab.input instanceof vscode.TabInputText ? [tab.input.uri.fsPath] : []);
	}

	/**
	 * Throws unsaved text away and closes every editor. Closing one with unsaved text would open a dialog.
	 *
	 * @returns When all of them are closed.
	 *
	 * @example
	 * await EditorDriver.closeAll();
	 */
	static async closeAll(): Promise<void> {
		for (const document of vscode.workspace.textDocuments.filter(d => d.isDirty)) {
			await vscode.window.showTextDocument(document);
			await vscode.commands.executeCommand('workbench.action.files.revert');
		}
		await vscode.commands.executeCommand('workbench.action.closeAllEditors');
	}
}
