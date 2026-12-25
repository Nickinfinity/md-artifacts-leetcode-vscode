import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';

/** Puts fixed words where a text differs per run or per machine. Pattern: Strategy (role interface) */
export type GoldenNormaliser = (text: string) => string;

/**
 * Compares a text with its stored file, byte for byte. A missing file fails: a golden that writes
 * itself on the first run would accept whatever the code gives that day.
 *
 * Pattern: Strategy (context)
 *
 * @example
 * new Golden('preview').matches('idle.html', html);
 */
export class Golden {
	private readonly root: string;

	/**
	 * @param folder    - Folder under `test/snapshots/`.
	 * @param normalise - Applied before comparing and before writing; changes nothing by default.
	 *
	 * @example
	 * new Golden('settings', html => html.replaceAll(nonce, 'NONCE'));
	 */
	constructor(folder: string, private readonly normalise: GoldenNormaliser = text => text) {
		this.root = path.join(Golden.repositoryRoot(), 'test', 'snapshots', folder);
	}

	/**
	 * Finds the repo by walking up to `package.json`, so it works from `dist/` and from `dist/<task>/`.
	 *
	 * @returns The absolute folder that holds `package.json`.
	 *
	 * @example
	 * path.join(Golden.repositoryRoot(), 'package.json');
	 */
	static repositoryRoot(): string {
		let folder = __dirname;
		while (!fs.existsSync(path.join(folder, 'package.json'))) {
			const parent = path.dirname(folder);
			if (parent === folder) { throw new Error(`No package.json above ${__dirname}`); }
			folder = parent;
		}
		return folder;
	}

	/**
	 * Asserts that `actual`, normalised, equals the stored file. `UPDATE_GOLDEN=1` writes it instead.
	 *
	 * @param fileName - File name inside the folder, with its extension.
	 * @param actual   - What the code gives now.
	 * @returns Nothing; it throws on a missing file, on any difference, and on a name outside the folder.
	 *
	 * @example
	 * golden.matches('page.html', panel.html);
	 */
	matches(fileName: string, actual: string): void {
		const file = path.resolve(this.root, fileName);
		if (!file.startsWith(this.root + path.sep)) { throw new Error(`Golden "${fileName}" lies outside ${this.root}`); }
		const text = this.normalise(actual);
		if (process.env.UPDATE_GOLDEN === '1') {
			fs.mkdirSync(path.dirname(file), { recursive: true });
			fs.writeFileSync(file, text, 'utf8');
			return;
		}
		assert.ok(fs.existsSync(file), `No golden ${file}. Run with UPDATE_GOLDEN=1, then read the file before you commit it.`);
		assert.strictEqual(text, fs.readFileSync(file, 'utf8'), `${fileName} differs from its golden`);
	}
}
