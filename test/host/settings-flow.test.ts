import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { ExtensionRig } from '../support/extension-rig.js';
import type { RigPanel } from '../support/extension-rig.js';
import { LoadedExtension } from '../support/loaded-extension.js';
import { TemporaryVault } from '../support/temporary-vault.js';

const SETTINGS = 'md-leetcode.settings';
const CONFIGURED = 'md-leetcode.vaultConfigured';

suite('settings flow', () => {
	let folder: TemporaryVault;
	let rig: ExtensionRig | undefined;

	setup(() => { folder = new TemporaryVault(); });
	teardown(async () => {
		await rig?.stop();
		rig = undefined;
		folder.remove();
	});

	/** Starts with a stored vault and opens the settings. */
	const openSettings = async (): Promise<[ExtensionRig, RigPanel]> => {
		const running = rig = await ExtensionRig.start({ vaultPath: folder.root });
		await running.run(SETTINGS);
		return [running, running.panels[0]];
	};

	test('a first start opens settings', async () => {
		const running = rig = await ExtensionRig.start();

		assert.strictEqual(running.panels.length, 1);
		const [panel] = running.panels;
		assert.strictEqual(panel.viewType, 'settings');
		assert.strictEqual(panel.title, 'MD Artifacts: AI LeetCode Trainer - Settings');
		assert.strictEqual(panel.column, vscode.ViewColumn.One);
		const { localResourceRoots, ...options } = panel.options;
		assert.deepStrictEqual(options, { enableScripts: true, retainContextWhenHidden: true });
		const extension = await LoadedExtension.ready();
		assert.deepStrictEqual(
			localResourceRoots?.map(uri => uri.fsPath),
			[path.join(extension.extensionPath, 'src', 'ui')],
		);
		assert.deepStrictEqual(panel.posted, [{ command: 'updateUseVaultRoot', value: false }]);
		assert.strictEqual(running.contextKeys.get(CONFIGURED), false);
	});

	test('a start with a stored vault opens no settings, and opening posts path and box', async () => {
		const running = rig = await ExtensionRig.start({ vaultPath: folder.root });
		assert.strictEqual(running.panels.length, 0);
		assert.strictEqual(running.contextKeys.get(CONFIGURED), true);

		await running.run(SETTINGS);

		assert.deepStrictEqual(running.panels[0].posted, [
			{ command: 'updatePath', path: folder.root },
			{ command: 'updateUseVaultRoot', value: false },
		]);
	});

	test('a valid folder is stored, announced and gets LeetCode/', async () => {
		const running = rig = await ExtensionRig.start();
		const [panel] = running.panels;
		running.answerFolder(folder.root);

		await panel.send({ command: 'selectFolder' });

		assert.deepStrictEqual(running.folderRequests, [
			{ canSelectFiles: false, canSelectFolders: true, canSelectMany: false, openLabel: 'Select Vault' },
		]);
		assert.strictEqual(running.state.get('vaultPath'), folder.root);
		assert.deepStrictEqual(running.notices(), [`information: Obsidian vault path saved: ${folder.root}`]);
		assert.deepStrictEqual(folder.tree(), ['.obsidian', 'LeetCode']);
		assert.strictEqual(running.contextKeys.get(CONFIGURED), true);
		assert.deepStrictEqual(panel.posted.at(-1), { command: 'updatePath', path: folder.root });
	});

	test('a folder without .obsidian is refused', async () => {
		const plain = new TemporaryVault(false);
		try {
			const running = rig = await ExtensionRig.start();
			const [panel] = running.panels;
			running.answerFolder(plain.root);

			await panel.send({ command: 'selectFolder' });

			assert.deepStrictEqual(running.notices(), [
				`error: "${plain.root}" is not a valid Obsidian vault. The selected folder must contain a .obsidian directory.`,
			]);
			assert.strictEqual(running.state.has('vaultPath'), false);
			assert.strictEqual(running.contextKeys.get(CONFIGURED), false);
			assert.strictEqual(panel.posted.length, 1);
			assert.deepStrictEqual(plain.tree(), []);
		} finally {
			plain.remove();
		}
	});

	test('no folder warns', async () => {
		const running = rig = await ExtensionRig.start();
		const [panel] = running.panels;

		await panel.send({ command: 'selectFolder' });

		assert.deepStrictEqual(running.notices(), ['warning: No folder selected.']);
		assert.strictEqual(running.state.has('vaultPath'), false);
		assert.strictEqual(panel.posted.length, 1);
	});

	test('the box on and off never deletes', async () => {
		const [running, panel] = await openSettings();
		folder.write('LeetCode/keep.md', 'keep');
		const full = ['.obsidian', 'LeetCode', path.join('LeetCode', 'keep.md')];

		for (const value of [true, false]) {
			await panel.send({ command: 'setUseVaultRoot', value });
			assert.strictEqual(running.state.get('useVaultRoot'), value);
			assert.strictEqual(running.contextKeys.get(CONFIGURED), true);
			assert.deepStrictEqual(folder.tree(), full);
		}
	});

	test('the box on creates no LeetCode/, the box off creates it again', async () => {
		const [running, panel] = await openSettings();
		// Activation made it, so it is deleted after the start.
		fs.rmdirSync(folder.path('LeetCode'));

		await panel.send({ command: 'setUseVaultRoot', value: true });
		assert.deepStrictEqual(folder.tree(), ['.obsidian']);

		await panel.send({ command: 'setUseVaultRoot', value: false });
		assert.strictEqual(running.state.get('useVaultRoot'), false);
		assert.deepStrictEqual(folder.tree(), ['.obsidian', 'LeetCode']);
	});

	test('shown again posts the current values', async () => {
		const [, panel] = await openSettings();
		await panel.send({ command: 'setUseVaultRoot', value: true });
		assert.strictEqual(panel.posted.length, 2);

		panel.showAgain();

		assert.deepStrictEqual(panel.posted.slice(2), [
			{ command: 'updatePath', path: folder.root },
			{ command: 'updateUseVaultRoot', value: true },
		]);
	});
});
