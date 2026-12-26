import * as assert from 'node:assert';
import * as core from 'md-artifacts-client-lib-ts/core';
import * as page from 'md-artifacts-client-lib-ts/html';
import * as rules from 'md-artifacts-client-lib-ts/testing';
import * as host from 'md-artifacts-client-lib-ts/vscode';

suite('md-artifacts-client-lib-ts', () => {
	test('all four entry points load in VS Code', () => {
		const loaded = [core.LanguageCatalog, page.Html, rules.RuleReport, host.VsNotifier, host.VsConfirmPrompt];
		assert.deepStrictEqual(loaded.map(entry => typeof entry), loaded.map(() => 'function'));
	});
});
