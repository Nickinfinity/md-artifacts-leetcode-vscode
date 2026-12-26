import * as vscode from 'vscode';
import type { EditorSettings } from './editor-settings.js';

/**
 * `EditorSettings` over VS Code.
 *
 * Pattern: Adapter
 *
 * @example
 * const settings: EditorSettings = new VsEditorSettings(vscode.workspace);
 */
export class VsEditorSettings implements EditorSettings {
	/**
	 * Takes the part of VS Code it calls.
	 *
	 * @param workspace - Gives the configuration, a new one per call, because one goes stale.
	 * @example
	 * new VsEditorSettings(vscode.workspace);
	 */
	constructor(private readonly workspace: Pick<typeof vscode.workspace, 'getConfiguration'>) {}

	/** @inheritdoc */
	userValue(key: string): unknown {
		return this.workspace.getConfiguration().inspect(key)?.globalValue;
	}

	/** @inheritdoc */
	async set(key: string, value: unknown): Promise<void> {
		await this.workspace.getConfiguration().update(key, value, vscode.ConfigurationTarget.Global);
	}
}
