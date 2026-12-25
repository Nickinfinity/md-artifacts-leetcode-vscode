import * as assert from 'node:assert';
import * as vscode from 'vscode';
import { LoadedExtension } from '../support/loaded-extension.js';

const COMMANDS = ['md-leetcode.settings', 'md-leetcode.create', 'md-leetcode.open', 'md-leetcode.endChallenge'];

suite('activation in VS Code', () => {
	test('the extension activates', async () => {
		assert.strictEqual((await LoadedExtension.ready()).isActive, true);
	});

	test('its four commands are registered', async () => {
		// VS Code adds its own ids for the view (md-leetcode.view…), so this is not an equality.
		const known = new Set(await vscode.commands.getCommands(true));
		assert.deepStrictEqual(COMMANDS.filter(id => !known.has(id)), []);
	});
});
