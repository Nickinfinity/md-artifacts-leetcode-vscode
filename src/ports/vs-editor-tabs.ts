import * as vscode from 'vscode';
import type { EditorTabs } from './editor-tabs.js';

/**
 * `EditorTabs` over VS Code.
 *
 * Pattern: Adapter
 *
 * @example
 * const tabs: EditorTabs = new VsEditorTabs(vscode.window, vscode.workspace, vscode.languages);
 */
export class VsEditorTabs implements EditorTabs {
	/**
	 * Takes the parts of VS Code it calls. Their state is read at each call, so it stays current.
	 *
	 * @param window - Shows and closes tabs.
	 * @param workspace - Opens and holds documents.
	 * @param languages - Sets the language of a document.
	 * @example
	 * new VsEditorTabs(vscode.window, vscode.workspace, vscode.languages);
	 */
	constructor(
		private readonly window: Pick<typeof vscode.window, 'showTextDocument' | 'tabGroups'>,
		private readonly workspace: Pick<typeof vscode.workspace, 'openTextDocument' | 'textDocuments'>,
		private readonly languages: Pick<typeof vscode.languages, 'setTextDocumentLanguage'>,
	) {}

	/** @inheritdoc */
	async open(file: string, languageId: string): Promise<void> {
		const document = await this.workspace.openTextDocument(vscode.Uri.file(file));
		// It rejects for a language that no installed extension knows; the tab opens all the same.
		await this.languages.setTextDocumentLanguage(document, languageId).then(undefined, () => undefined);
		await this.window.showTextDocument(document, { viewColumn: vscode.ViewColumn.One, preview: false });
	}

	/** @inheritdoc */
	textOf(file: string): string | undefined {
		return this.workspace.textDocuments.find(document => this.is(file, document.uri))?.getText();
	}

	/** @inheritdoc */
	isOpen(file: string): boolean {
		return this.tabs(uri => this.is(file, uri)).length > 0;
	}

	/** @inheritdoc */
	async saveWithin(folder: string): Promise<void> {
		const unsaved = this.workspace.textDocuments.filter(document => document.isDirty && this.isWithin(folder, document.uri));
		await Promise.all(unsaved.map(document => document.save()));
	}

	/** @inheritdoc */
	async close(file: string): Promise<void> {
		await this.window.tabGroups.close(this.tabs(uri => this.is(file, uri)));
	}

	/** @inheritdoc */
	async closeWithin(folder: string): Promise<void> {
		await this.window.tabGroups.close(this.tabs(uri => this.isWithin(folder, uri)));
	}

	/** @inheritdoc */
	onChange(listener: () => void): { dispose(): void } {
		return this.window.tabGroups.onDidChangeTabs(() => listener());
	}

	/**
	 * Finds text tabs by what they show, in every column.
	 *
	 * @param shows - Says whether a tab with this file is wanted.
	 * @returns The tabs.
	 * @example
	 * this.tabs(uri => this.is(file, uri));
	 */
	private tabs(shows: (uri: vscode.Uri) => boolean): vscode.Tab[] {
		return this.window.tabGroups.all.flatMap(group => group.tabs)
			.filter(({ input }) => input instanceof vscode.TabInputText && shows(input.uri));
	}

	/**
	 * Says whether a URI is a file.
	 *
	 * @param file - Absolute path.
	 * @param uri - The URI of a document or tab.
	 * @returns `true` for that file on the disk.
	 * @example
	 * this.is('/attempts/a.py', document.uri);
	 */
	private is(file: string, uri: vscode.Uri): boolean {
		return uri.toString() === vscode.Uri.file(file).toString();
	}

	/**
	 * Says whether a URI lies below a folder.
	 *
	 * @param folder - Absolute path.
	 * @param uri - The URI of a document or tab.
	 * @returns `true` below it at any depth.
	 * @example
	 * this.isWithin('/attempts/project_1', document.uri);
	 */
	private isWithin(folder: string, uri: vscode.Uri): boolean {
		// With the `/`: `attempt_1` must not take `attempt_10`.
		return uri.toString().startsWith(`${vscode.Uri.file(folder).toString()}/`);
	}
}
