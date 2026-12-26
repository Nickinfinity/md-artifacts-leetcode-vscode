import type * as vscode from 'vscode';
import type { ChoicePrompt, ChoiceQuestion, ChoiceRow } from './choice-prompt.js';

/**
 * `ChoicePrompt` over the quick pick of VS Code.
 *
 * Pattern: Adapter
 *
 * @example
 * const choice: ChoicePrompt = new VsChoicePrompt(vscode.window);
 */
export class VsChoicePrompt implements ChoicePrompt {
	/**
	 * Takes the part of VS Code it calls.
	 *
	 * @param window - Shows the list.
	 * @example
	 * new VsChoicePrompt(vscode.window);
	 */
	constructor(private readonly window: Pick<typeof vscode.window, 'showQuickPick'>) {}

	/** @inheritdoc */
	async ask<Row extends ChoiceRow>(rows: readonly Row[], question: ChoiceQuestion): Promise<Row | undefined> {
		return this.window.showQuickPick(rows, question);
	}
}
