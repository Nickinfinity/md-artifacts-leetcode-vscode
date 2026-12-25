import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as vscode from 'vscode';
import { ExtensionRig } from '../support/extension-rig.js';
import { PageDriver } from '../support/page-driver.js';
import { TemporaryVault } from '../support/temporary-vault.js';

suite('ExtensionRig', () => {
	let vault: TemporaryVault;
	let rig: ExtensionRig | undefined;

	setup(() => { vault = new TemporaryVault(); });
	teardown(async () => {
		await rig?.stop();
		rig = undefined;
		vault.remove();
	});

	test('start opens settings of this build, not of the loaded one', async () => {
		rig = await ExtensionRig.start({ vaultPath: vault.root });
		const tabs = vscode.window.tabGroups.all.flatMap(group => group.tabs).length;
		await vscode.commands.executeCommand('md-leetcode.settings');
		assert.strictEqual(rig.panels.length, 1, 'the command must reach the build under test');
		assert.match(rig.panels[0].html, /webview:\/src\/ui\/styles\.css/);
		assert.strictEqual(vscode.window.tabGroups.all.flatMap(group => group.tabs).length, tabs, 'the loaded copy opened a tab');
	});

	test('setContext is recorded', async () => {
		rig = await ExtensionRig.start({ vaultPath: vault.root });
		assert.strictEqual(rig.contextKeys.get('md-leetcode.vaultConfigured'), true);
	});

	test('stop restores every replaced function', async () => {
		const read = () => [
			vscode.commands.registerCommand, vscode.commands.executeCommand,
			vscode.window.registerWebviewViewProvider, vscode.window.createWebviewPanel, vscode.window.createStatusBarItem,
			vscode.window.showQuickPick, vscode.window.showOpenDialog,
			vscode.window.showInformationMessage, vscode.window.showWarningMessage, vscode.window.showErrorMessage,
		];
		const before = read();
		const started = await ExtensionRig.start({ vaultPath: vault.root });
		assert.deepStrictEqual(read().filter((fn, i) => fn === before[i]), [], 'every one is replaced while it runs');
		await started.stop();
		assert.ok(read().every((fn, i) => fn === before[i]));
		assert.strictEqual(fs.existsSync(started.storageDir), false);
	});
});

suite('PageDriver', () => {
	const page = (policy: string, nonce: string) => `<!DOCTYPE html><html><head>${policy}</head><body data-phase="idle">
		<button id="go">Go</button><p id="gone" style="display:none">x</p>
		<script${nonce}>const api = acquireVsCodeApi();
		document.getElementById('go').addEventListener('click', () => api.postMessage({ command: 'go' }));</script></body></html>`;
	let driver: PageDriver | undefined;

	teardown(() => { driver?.close(); driver = undefined; });

	test('a page posts its click', async () => {
		driver = await PageDriver.open(page('', ''));
		await driver.click('#go');
		assert.deepStrictEqual(driver.posted, [{ command: 'go' }]);
		assert.strictEqual((await driver.element('#go')).visible, true);
		assert.strictEqual((await driver.element('#gone')).visible, false);
		assert.strictEqual((await driver.state()).phase, 'idle');
	});

	test('a missing element rejects', async () => {
		driver = await PageDriver.open(page('', ''));
		await assert.rejects(driver.click('#nothing'), /No element #nothing/);
	});

	test('a page keeps its nonce policy', async () => {
		const policy = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-abc';">`;
		driver = await PageDriver.open(page(policy, ' nonce="abc"'));
		await driver.click('#go');
		assert.deepStrictEqual(driver.posted, [{ command: 'go' }]);

		await driver.load(page(policy, ''));
		await driver.click('#go');
		assert.strictEqual(driver.posted.length, 1, 'a script without the nonce must stay dead');
	});
});
