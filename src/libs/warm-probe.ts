import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type { SafeJson } from '../shared/safe-json.js';
import type { LibInstaller } from './lib-installer.js';
import type { ParsedLibSpec } from './lib-spec-grammar.js';

/** Written when an install completes. */
const MARKER = '.leet-installed';

/**
 * Says whether an installed folder is still whole. macOS prunes `/var/folders` by age, file by file,
 * so a folder keeps its skeleton and loses contents. Each question was added because the one before
 * it answered yes for a broken folder: the marker, every warm path, the deeper probe of the
 * installer, and last, the dearest, that no file is missing.
 *
 * The marker is `{"files":N}`, the number of files after the install. A marker without a number is
 * cold, although that installs every old folder once more: the old markers sat on the folders that
 * were already broken. More files is warm, because a tool may write into the folder later.
 *
 * ponytail: a count is not a manifest, so a lost file that another written file replaces is not seen.
 *
 * Pattern: Specification
 *
 * @example
 * const warm = await new WarmProbe(new SafeJson()).holds(dir, installer, specs);
 */
export class WarmProbe {
	/**
	 * Takes the parser of the marker.
	 * @param json - Reads the marker.
	 * @example
	 * new WarmProbe(new SafeJson());
	 */
	constructor(private readonly json: SafeJson) {}

	/**
	 * Asks whether an earlier install is still whole.
	 * @param dir - The folder of a set.
	 * @param installer - Its installer.
	 * @param specs - The libraries of the set.
	 * @returns `true` only when the install can be skipped.
	 * @example
	 * await probe.holds(dir, installer, specs);
	 */
	async holds(dir: string, installer: LibInstaller, specs: readonly ParsedLibSpec[]): Promise<boolean> {
		for (const relative of [MARKER, ...installer.warmPaths(specs)]) {
			if (!await fs.access(path.join(dir, relative)).then(() => true, () => false)) { return false; }
		}
		if (installer.verifyWarm && !await installer.verifyWarm(dir, specs)) { return false; }
		const marker = await fs.readFile(path.join(dir, MARKER), 'utf-8').catch(() => '');
		const files = this.json.parse<{ files?: unknown }>(marker)?.files;
		return typeof files === 'number' && await this.count(dir, MARKER) >= files;
	}

	/**
	 * Marks a folder as complete, with the number of its files.
	 *
	 * @param dir - A finished install.
	 * @returns Resolves when the marker is written.
	 * @example
	 * await probe.record(buildDir);
	 */
	async record(dir: string): Promise<void> {
		await fs.writeFile(path.join(dir, MARKER), JSON.stringify({ files: await this.count(dir, MARKER) }), 'utf-8');
	}

	/**
	 * Counts files and links. A link is one and is not followed: the files behind the links of pnpm
	 * are counted where they lie, under `.pnpm/`.
	 *
	 * @param dir - Folder to walk.
	 * @param skip - A name left out in `dir` itself, so the marker never counts.
	 * @returns The number.
	 * @example
	 * await this.count(dir, MARKER);
	 */
	private async count(dir: string, skip?: string): Promise<number> {
		let count = 0;
		for (const entry of await fs.readdir(dir, { withFileTypes: true }).catch(() => [])) {
			if (entry.name === skip) { continue; }
			count += entry.isDirectory() ? await this.count(path.join(dir, entry.name)) : 1;
		}
		return count;
	}
}
