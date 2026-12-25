import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

/**
 * A vault in a temporary folder.
 *
 * Pattern: Test Fixture
 *
 * @example
 * const vault = new TemporaryVault();
 * vault.write('LeetCode/add.md', note);
 * vault.remove();
 */
export class TemporaryVault {
	private readonly outside: string[] = [];

	/** Absolute path of the vault. */
	readonly root = fs.mkdtempSync(path.join(os.tmpdir(), 'mdl-vault-'));

	/**
	 * @param obsidian - Whether the folder gets `.obsidian/`, which makes it a vault.
	 *
	 * @example
	 * new TemporaryVault(false); // a folder that is no vault
	 */
	constructor(obsidian = true) {
		if (obsidian) { this.folder('.obsidian'); }
	}

	/**
	 * Gives the absolute path of something in the vault.
	 *
	 * @param relative - Vault-relative path.
	 * @returns The absolute path.
	 *
	 * @example
	 * vault.path('LeetCode');
	 */
	path(relative: string): string { return path.join(this.root, relative); }

	/**
	 * Makes a folder with its parents.
	 *
	 * @param relative - Vault-relative path.
	 * @returns Nothing.
	 *
	 * @example
	 * vault.folder('LeetCode/Arrays');
	 */
	folder(relative: string): void { fs.mkdirSync(this.path(relative), { recursive: true }); }

	/**
	 * Writes a file, with its folder.
	 *
	 * @param relative - Vault-relative path.
	 * @param text     - The whole text.
	 * @returns Nothing.
	 *
	 * @example
	 * vault.write('LeetCode/add.md', note);
	 */
	write(relative: string, text: string): void {
		this.folder(path.dirname(relative));
		fs.writeFileSync(this.path(relative), text);
	}

	/**
	 * Reads a file.
	 *
	 * @param relative - Vault-relative path.
	 * @returns Its text.
	 *
	 * @example
	 * vault.read('LeetCode/add.md');
	 */
	read(relative: string): string { return fs.readFileSync(this.path(relative), 'utf8'); }

	/**
	 * Links a folder of the vault to a new folder outside it.
	 *
	 * @param relative - Vault-relative path of the link.
	 * @returns Nothing.
	 *
	 * @example
	 * vault.link('Linked');
	 */
	link(relative: string): void {
		const target = fs.mkdtempSync(path.join(os.tmpdir(), 'mdl-outside-'));
		this.outside.push(target);
		fs.symlinkSync(target, this.path(relative), 'dir');
	}

	/**
	 * Lists the vault.
	 *
	 * @returns Every path below the root, sorted.
	 *
	 * @example
	 * vault.tree(); // → ['.obsidian']
	 */
	tree(): string[] { return fs.readdirSync(this.root, { recursive: true, encoding: 'utf8' }).sort(); }

	/**
	 * Removes the vault and what it links to.
	 *
	 * @returns Nothing.
	 *
	 * @example
	 * teardown(() => vault.remove());
	 */
	remove(): void {
		for (const folder of [this.root, ...this.outside]) { fs.rmSync(folder, { recursive: true, force: true }); }
	}
}
