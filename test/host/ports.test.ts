import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as vscode from 'vscode';
import type { EditorTabs } from '../../src/ports/editor-tabs.js';
import type { FileStore } from '../../src/ports/file-store.js';
import { VsChoicePrompt } from '../../src/ports/vs-choice-prompt.js';
import { VsEditorSettings } from '../../src/ports/vs-editor-settings.js';
import { VsEditorTabs } from '../../src/ports/vs-editor-tabs.js';
import { VsFileStore } from '../../src/ports/vs-file-store.js';
import { VsFolderPrompt } from '../../src/ports/vs-folder-prompt.js';
import { EditorDriver } from '../support/editor-driver.js';
import { TemporaryVault } from '../support/temporary-vault.js';

suite('ports over VS Code', () => {
	let folder: TemporaryVault;
	setup(() => { folder = new TemporaryVault(false); });
	teardown(async () => {
		await EditorDriver.closeAll();
		folder.remove();
	});

	suite('VsFileStore', () => {
		const files: FileStore = new VsFileStore(vscode.workspace.fs);

		test('SECURITY: a link is never listed as a plain folder or file', async () => {
			folder.folder('real');
			folder.write('note.md', 'a');
			folder.link('linked');
			fs.symlinkSync(folder.path('note.md'), folder.path('linked.md'));
			fs.symlinkSync(folder.path('gone'), folder.path('broken.md'));
			const kinds = Object.fromEntries((await files.list(folder.root)).map(({ name, kind }) => [name, kind]));
			assert.deepStrictEqual(kinds, {
				'real': 'folder', 'note.md': 'file', 'linked': 'linked-folder', 'linked.md': 'linked-file', 'broken.md': 'other',
			});
		});

		test('it writes and reads text, and creates folders with their parents', async () => {
			await files.createFolder(folder.path('a/b'));
			await files.createFolder(folder.path('a/b'));
			await files.write(folder.path('new/note.md'), '');
			await files.write(folder.path('a/b/note #1?.md'), 'é\r\n');
			assert.strictEqual(await files.read(folder.path('a/b/note #1?.md')), 'é\r\n');
			assert.deepStrictEqual(folder.tree(), ['a', 'a/b', 'a/b/note #1?.md', 'new', 'new/note.md']);
		});

		test('it lists one level only', async () => {
			folder.write('a/b/c.md', '');
			assert.deepStrictEqual(await files.list(folder.path('a')), [{ name: 'b', kind: 'folder' }]);
		});

		test('it deletes a whole folder', async () => {
			folder.write('a/b/c.md', '');
			await files.delete(folder.path('a'));
			assert.deepStrictEqual(folder.tree(), []);
		});

		test('SECURITY: deleting a link, or a folder with one, leaves alone what it points at', async () => {
			folder.write('kept/note.md', 'a');
			folder.folder('run');
			fs.symlinkSync(folder.path('kept'), folder.path('run/linked'), 'dir');
			fs.symlinkSync(folder.path('kept'), folder.path('top'), 'dir');
			await files.delete(folder.path('run'));
			await files.delete(folder.path('top'));
			assert.deepStrictEqual(folder.tree(), ['kept', 'kept/note.md']);
		});

		test('reading what is missing rejects, deleting it does not', async () => {
			await assert.rejects(files.read(folder.path('no.md')));
			await assert.rejects(files.list(folder.path('no')));
			await files.delete(folder.path('no'));
		});
	});

	suite('VsEditorTabs', () => {
		const tabs: EditorTabs = new VsEditorTabs(vscode.window, vscode.workspace, vscode.languages);
		const write = (relative: string): string => {
			folder.write(relative, 'one\n');
			return folder.path(relative);
		};

		test('it opens a file in the first column, in a tab that stays, in its language', async () => {
			const file = write('a.txt');
			await tabs.open(file, 'python');
			const [tab, ...others] = vscode.window.tabGroups.all.flatMap(group => group.tabs);
			assert.deepStrictEqual([tab.isPreview, tab.group.viewColumn, others.length], [false, vscode.ViewColumn.One, 0]);
			assert.deepStrictEqual(EditorDriver.tabs(), [file]);
			assert.strictEqual(vscode.window.activeTextEditor?.document.languageId, 'python');
		});

		test('a language that VS Code does not know changes nothing', async () => {
			const file = write('a.txt');
			await tabs.open(file, 'no-such-language');
			assert.deepStrictEqual(EditorDriver.tabs(), [file]);
			assert.strictEqual(vscode.window.activeTextEditor?.document.languageId, 'plaintext');
		});

		test('it rejects for a missing file', async () => {
			await assert.rejects(tabs.open(folder.path('no.txt'), 'python'));
		});

		test('textOf gives unsaved text, and undefined for a file that nobody opened', async () => {
			const file = write('a.txt');
			assert.strictEqual(tabs.textOf(file), undefined);
			await tabs.open(file, 'plaintext');
			await EditorDriver.type(file, 'two\n');
			assert.strictEqual(tabs.textOf(file), 'two\n');
			assert.strictEqual(folder.read('a.txt'), 'one\n');
		});

		test('close takes the tabs of one file in every column, and no other', async () => {
			const [file, other] = [write('a.txt'), write('b.txt')];
			await tabs.open(other, 'plaintext');
			await tabs.open(file, 'plaintext');
			await vscode.window.showTextDocument(vscode.Uri.file(file), { viewColumn: vscode.ViewColumn.Two, preview: false });
			assert.deepStrictEqual(EditorDriver.tabs(), [other, file, file]);
			await tabs.close(file);
			assert.deepStrictEqual([EditorDriver.tabs(), tabs.isOpen(file), tabs.isOpen(other)], [[other], false, true]);
			await tabs.close(file);
		});

		test('SECURITY: saveWithin leaves a sibling with the same prefix unsaved', async () => {
			const [inside, sibling] = [write('attempt_1/src/a.txt'), write('attempt_10/a.txt')];
			for (const file of [inside, sibling]) { await EditorDriver.type(file, 'two\n'); }
			await tabs.saveWithin(folder.path('attempt_1'));
			assert.deepStrictEqual([folder.read('attempt_1/src/a.txt'), folder.read('attempt_10/a.txt')], ['two\n', 'one\n']);
		});

		test('SECURITY: closeWithin leaves a sibling with the same prefix open, and closes hidden tabs too', async () => {
			const [first, second, sibling] = [write('attempt_1/a.txt'), write('attempt_1/src/b.txt'), write('attempt_10/a.txt')];
			for (const file of [first, second, sibling]) { await tabs.open(file, 'plaintext'); }
			await tabs.closeWithin(folder.path('attempt_1'));
			assert.deepStrictEqual(EditorDriver.tabs(), [sibling]);
		});

		test('onChange calls until it is disposed', async () => {
			let calls = 0;
			const watching = tabs.onChange(() => { calls++; });
			await tabs.open(write('a.txt'), 'plaintext');
			const seen = calls;
			watching.dispose();
			await tabs.open(write('b.txt'), 'plaintext');
			assert.ok(seen > 0);
			assert.strictEqual(calls, seen);
		});
	});

	suite('VsEditorSettings', () => {
		const settings = new VsEditorSettings(vscode.workspace);
		const key = 'editor.tabCompletion';

		test('it reads and writes the value of the user, and undefined removes it', async () => {
			assert.strictEqual(settings.userValue(key), undefined);
			await settings.set(key, 'on');
			assert.strictEqual(settings.userValue(key), 'on');
			assert.strictEqual(vscode.workspace.getConfiguration().get(key), 'on');
			await settings.set(key, undefined);
			assert.strictEqual(settings.userValue(key), undefined);
		});

		test('it rejects for a setting that VS Code does not know', async () => {
			await assert.rejects(settings.set('no.such.setting', 1));
			assert.strictEqual(settings.userValue('no.such.setting'), undefined);
		});
	});

	// Nobody can answer a real dialog here, so these two get a window that does.
	suite('VsChoicePrompt and VsFolderPrompt', () => {
		test('the list gets the rows and the question, and gives back the row of the caller', async () => {
			const rows = [{ label: 'a', path: 'x' }, { label: 'b', path: 'y' }];
			const question = { title: 't', placeHolder: 'p', matchOnDescription: true, matchOnDetail: true };
			const seen: unknown[] = [];
			const answering = (answer: unknown): VsChoicePrompt => new VsChoicePrompt({
				showQuickPick: (async (...asked: unknown[]) => { seen.push(...asked); return answer; }) as unknown as typeof vscode.window.showQuickPick,
			});
			assert.strictEqual(await answering(rows[1]).ask(rows, question), rows[1]);
			assert.strictEqual(await answering(undefined).ask(rows, {}), undefined);
			assert.deepStrictEqual(seen, [rows, question, rows, {}]);
		});

		test('the dialog asks for one folder and gives its path', async () => {
			const seen: unknown[] = [];
			const answering = (answer: vscode.Uri[] | undefined): VsFolderPrompt => new VsFolderPrompt({
				showOpenDialog: async asked => { seen.push(asked); return answer; },
			});
			assert.strictEqual(await answering([vscode.Uri.file('/vault')]).ask('Select Vault'), '/vault');
			assert.strictEqual(await answering(undefined).ask('Select Vault'), undefined);
			assert.strictEqual(await answering([]).ask('Select Vault'), undefined);
			assert.deepStrictEqual(seen, Array(3).fill({ canSelectFiles: false, canSelectFolders: true, canSelectMany: false, openLabel: 'Select Vault' }));
		});
	});
});
