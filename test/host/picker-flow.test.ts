import * as assert from 'node:assert';
import * as fs from 'node:fs';
import { ExtensionRig } from '../support/extension-rig.js';
import type { RigPick } from '../support/extension-rig.js';
import { TemporaryVault } from '../support/temporary-vault.js';

const OPEN = 'md-leetcode.open';
const SETTLE_MS = 150;

/**
 * Exercise notes with only a frontmatter: enough for a row.
 *
 * Pattern: Factory
 */
class PickerNote {
	/**
	 * @param title - Its title.
	 * @param extra - Further frontmatter lines.
	 * @returns The text of the note.
	 *
	 * @example
	 * PickerNote.text('A', 'difficulty: hard');
	 */
	static text(title: string, ...extra: string[]): string {
		return ['---', 'artifactType: leetcode', 'leetcodeType: function', `title: ${title}`, ...extra, '---', ''].join('\n');
	}
}

/**
 * Reads what a rig showed.
 *
 * Pattern: Adapter
 */
class Shown {
	/**
	 * @param pick - One picker.
	 * @returns The labels of its rows.
	 *
	 * @example
	 * Shown.labels(rig.picks[0]);
	 */
	static labels(pick: RigPick): string[] { return pick.items.map(item => item.label); }

	/**
	 * Gives the extension time to do what it should not do.
	 *
	 * @returns After a short while.
	 *
	 * @example
	 * await Shown.settle();
	 */
	static settle(): Promise<void> { return new Promise(resolve => { setTimeout(resolve, SETTLE_MS); }); }
}

suite('picker flow', () => {
	let vault: TemporaryVault;
	let rig: ExtensionRig | undefined;

	setup(() => { vault = new TemporaryVault(); });
	teardown(async () => {
		await rig?.stop();
		rig = undefined;
		vault.remove();
	});

	/** A vault-root layout: `.obsidian`, a symlinked folder and a normal folder. */
	const openVaultRoot = async (): Promise<string[]> => {
		vault.folder('Notes');
		vault.link('Linked');
		rig = await ExtensionRig.start({ vaultPath: vault.root, useVaultRoot: true });
		await rig.run(OPEN);
		const running = rig;
		await running.until('the picker', () => running.picks.length === 1);
		return Shown.labels(running.picks[0]);
	};

	test('with useVaultRoot on, neither .obsidian nor a symlinked folder reaches showQuickPick', async () => {
		const labels = await openVaultRoot();
		assert.deepStrictEqual(labels.filter(label => label.includes('.obsidian')), []);
		assert.deepStrictEqual(labels.filter(label => label.includes('Linked')), []);
	});

	test('a normal folder next to them does', async () => {
		assert.ok((await openVaultRoot()).includes('$(folder) Notes'));
	});

	test('rows: up, folders, exercises, with title and placeholder', async () => {
		vault.folder('LeetCode/Strings');
		vault.folder('LeetCode/Arrays/Easy');
		vault.write('LeetCode/solved.md', PickerNote.text('Alpha', 'difficulty: easy', 'status: solved'));
		vault.write('LeetCode/hard.md', PickerNote.text('Beta', 'difficulty: hard'));
		vault.write('LeetCode/easy.md', PickerNote.text('Gamma', 'difficulty: easy', 'algorithm: Hash Map', 'tags: [array]'));
		vault.write('LeetCode/Arrays/two.md', PickerNote.text('Two', 'difficulty: medium', 'status: attempted'));
		vault.write('LeetCode/readme.txt', 'not a row');
		const running = rig = await ExtensionRig.start({ vaultPath: vault.root });
		running.answerPick(rows => rows.find(row => row.label === '$(folder) Arrays'));
		await running.run(OPEN);
		await running.until('two pickers', () => running.picks.length === 2);

		const [top, inside] = running.picks;
		assert.deepStrictEqual(top.options, {
			title: 'LeetCode artifacts', placeHolder: 'Pick a folder or a problem',
			matchOnDescription: true, matchOnDetail: true,
		});
		assert.deepStrictEqual(top.items.map(row => [row.label, row.description, row.detail]), [
			['$(folder) Arrays', '', ''],
			['$(folder) Strings', '', ''],
			['$(circle-large-outline) Gamma', 'Easy · Unsolved', 'Hash Map · #array'],
			['$(circle-large-outline) Beta', 'Hard · Unsolved', ''],
			['$(check) Alpha', 'Easy · Solved', ''],
		]);
		assert.strictEqual(inside.options.title, 'LeetCode artifacts · Arrays');
		assert.deepStrictEqual(inside.items.map(row => [row.label, row.description]), [
			['$(arrow-left) ..', ''],
			['$(folder) Easy', ''],
			['$(warning) Two', 'Medium · Attempted'],
		]);
	});

	test('into a folder and back', async () => {
		vault.folder('LeetCode/Arrays/Easy');
		const running = rig = await ExtensionRig.start({ vaultPath: vault.root });
		for (const label of ['$(folder) Arrays', '$(folder) Easy', '$(arrow-left) ..', '$(arrow-left) ..']) {
			running.answerPick(rows => rows.find(row => row.label === label));
		}
		await running.run(OPEN);
		await running.until('five pickers', () => running.picks.length === 5);

		assert.deepStrictEqual(running.picks.map(pick => pick.options.title), [
			'LeetCode artifacts',
			'LeetCode artifacts · Arrays',
			'LeetCode artifacts · Arrays/Easy',
			'LeetCode artifacts · Arrays',
			'LeetCode artifacts',
		]);
		// An empty folder below the root shows only the way up, and says where it leads.
		assert.deepStrictEqual(running.picks[2].items.map(row => [row.label, row.description]), [['$(arrow-left) ..', 'Arrays']]);
		assert.deepStrictEqual(Shown.labels(running.picks[4]), ['$(folder) Arrays']);
		assert.deepStrictEqual(running.notices(), []);
	});

	test('Escape opens nothing', async () => {
		vault.write('LeetCode/a.md', PickerNote.text('A'));
		const running = rig = await ExtensionRig.start({ vaultPath: vault.root });
		running.openSidebar();
		const before = running.events.length;
		await running.run(OPEN);
		await running.until('the picker', () => running.picks.length === 1);
		await Shown.settle();

		assert.strictEqual(running.picks.length, 1);
		assert.strictEqual(running.events.length, before);
	});

	test('a stored folder without .obsidian says so twice and shows no picker', async () => {
		const running = rig = await ExtensionRig.start({ vaultPath: vault.root });
		fs.rmdirSync(vault.path('.obsidian'));
		await running.run(OPEN);
		await running.until('two notices', () => running.notices().length === 2);

		assert.deepStrictEqual(running.notices(), [
			`error: "${vault.root}" is not a valid Obsidian vault. The selected folder must contain a .obsidian directory.`,
			'error: Obsidian vault is not configured.',
		]);
		assert.strictEqual(running.picks.length, 0);
	});

	test('no stored vault says it is not configured', async () => {
		const running = rig = await ExtensionRig.start();
		await running.run(OPEN);
		await running.until('the notice', () => running.notices().length > 0);
		await Shown.settle();

		assert.deepStrictEqual(running.notices(), ['error: Obsidian vault is not configured.']);
		assert.strictEqual(running.picks.length, 0);
	});

	test('a missing exercises directory is reported', async () => {
		const running = rig = await ExtensionRig.start({ vaultPath: vault.root });
		fs.rmdirSync(vault.path('LeetCode'));
		await running.run(OPEN);
		await running.until('the notice', () => running.notices().length > 0);

		assert.deepStrictEqual(running.notices(), ['error: LeetCode directory is missing from the vault.']);
		assert.strictEqual(running.picks.length, 0);
	});

	test('an empty exercises directory is reported', async () => {
		const running = rig = await ExtensionRig.start({ vaultPath: vault.root });
		await running.run(OPEN);
		await running.until('the notice', () => running.notices().length > 0);

		assert.deepStrictEqual(running.notices(), ['information: No LeetCode artifacts found.']);
		assert.strictEqual(running.picks.length, 0);
	});
});
