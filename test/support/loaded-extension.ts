import * as vscode from 'vscode';

/**
 * The copy of this extension that VS Code itself loads from `dist/src/`. It starts on its own a
 * little after the window, and without a vault it opens Settings then, over whatever a test shows.
 *
 * Pattern: Facade
 *
 * @example
 * const extension = await LoadedExtension.ready();
 */
export class LoadedExtension {
	private static readonly NAME = 'md-artifacts-leetcode-vscode';

	/**
	 * Waits until the loaded copy has started, so that nothing of it happens during a test.
	 *
	 * @returns The active extension; it rejects when VS Code did not load one.
	 *
	 * @example
	 * (await LoadedExtension.ready()).extensionUri;
	 */
	static async ready(): Promise<vscode.Extension<unknown>> {
		const extension = vscode.extensions.all.find(e => e.packageJSON.name === LoadedExtension.NAME);
		if (!extension) { throw new Error(`VS Code did not load ${LoadedExtension.NAME}`); }
		await extension.activate();
		return extension;
	}
}
