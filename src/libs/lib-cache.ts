import { createHash } from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import type { RunOutcome } from '../ports/process-runner.js';
import type { LibEcosystem } from '../types/languages.js';
import type { Ecosystem } from './ecosystem.js';
import type { EcosystemRegistry } from './ecosystem-registry.js';
import type { LibInstaller } from './lib-installer.js';
import type { ParsedLibSpec } from './lib-spec-grammar.js';
import type { WarmProbe } from './warm-probe.js';

/** How much of the output of a failed installer is kept. */
const MAX_OUTPUT = 2_000;

/**
 * The folder of an installed set, or a sentence to show for each case.
 *
 * Pattern: DTO
 *
 * @example
 * const result: LibEnvResult = { ok: false, reason: 'mvn not found — install Maven …' };
 */
export type LibEnvResult =
	| { readonly ok: true; readonly dir: string }
	| { readonly ok: false; readonly reason: string };

/**
 * The one door to the folders of libraries, shared by the extension and the grading scripts, which
 * have no extension storage, so the folders lie in the temp folder of the system.
 *
 * Pattern: Proxy (cache)
 *
 * @example
 * const result = await new LibCache(ecosystems, new WarmProbe(new SafeJson())).resolve('pip', ['numpy>=2']);
 */
export class LibCache {
	/**
	 * Takes the registries and the warm probe.
	 * @param ecosystems - The registries.
	 * @param probe - Says whether a folder is whole.
	 * @example
	 * new LibCache(ecosystems, new WarmProbe(new SafeJson()));
	 */
	constructor(private readonly ecosystems: EcosystemRegistry, private readonly probe: WarmProbe) {}

	/**
	 * The folder of exactly this set. The registry is part of the key: without it `['react']` would
	 * name one folder for the npm and the PyPI package, and a Python run could get a `node_modules`.
	 * The root is read on each call, so `MD_LEETCODE_LIBCACHE` counts whenever it is set.
	 *
	 * @param id - The registry.
	 * @param specs - The entries of `libs:`, in any order.
	 * @returns An absolute path made of a hash; nothing of a note is in it.
	 * @example
	 * cache.folder('pip', ['numpy>=2']); // '…/md-leetcode-libcache/pip-9f2c…'
	 */
	folder(id: LibEcosystem, specs: readonly string[]): string {
		const key = createHash('sha256')
			.update(`${id}\n${[...specs].sort((a, b) => a.localeCompare(b)).join('\n')}`)
			.digest('hex')
			.slice(0, 16);
		const root = process.env.MD_LEETCODE_LIBCACHE ?? path.join(os.tmpdir(), 'md-leetcode-libcache');
		return path.join(root, `${id}-${key}`);
	}

	/**
	 * Gives the folder of the set, installing it when it is not warm. The grammar is asked on every
	 * call, before the warm check: a warm folder must not let an unchecked entry through.
	 *
	 * @param id - The registry.
	 * @param specs - The entries of `libs:` as written, untrusted.
	 * @returns The folder, or why the libraries are not there. It does not reject for a failed install.
	 * @example
	 * await cache.resolve('cargo', ['serde@^1']);
	 */
	async resolve(id: LibEcosystem, specs: readonly string[]): Promise<LibEnvResult> {
		const ecosystem = this.ecosystems.get(id);
		if (!ecosystem) { return { ok: false, reason: `no installer for '${id}' libraries` }; }

		const parsed = this.parseAll(ecosystem, specs);
		if (!parsed.ok) { return parsed; }

		const dir = this.folder(id, specs);
		if (specs.length === 0 || await this.probe.holds(dir, ecosystem.installer, parsed.specs)) {
			return { ok: true, dir };
		}
		return this.install(ecosystem.installer, dir, parsed.specs);
	}

	/**
	 * All or nothing: a partly installed set fails later, further from the cause.
	 *
	 * @param ecosystem - Its grammar is asked.
	 * @param raws - The entries.
	 * @returns Their fields, or a refusal that names each refused one.
	 * @example
	 * this.parseAll(pip, ['numpy', '-r x']);
	 */
	private parseAll(
		ecosystem: Ecosystem, raws: readonly string[],
	): { ok: true; specs: ParsedLibSpec[] } | { ok: false; reason: string } {
		const specs: ParsedLibSpec[] = [];
		const refused: string[] = [];
		for (const raw of raws) {
			const parsed = ecosystem.grammar.parse(raw);
			if (parsed.ok) { specs.push(parsed.spec); } else { refused.push(parsed.reason); }
		}
		return refused.length === 0
			? { ok: true, specs }
			: { ok: false, reason: `refused library specs: ${refused.join('; ')}` };
	}

	/**
	 * Installs and marks the folder. A relocatable set is built in `<dir>.tmp-<pid>` and renamed, so a
	 * second window never sees a half built folder.
	 *
	 * @param installer - Installer of the set.
	 * @param dir - Where the set belongs.
	 * @param specs - Its libraries.
	 * @returns The folder, or why the install failed. A failed install gets no marker.
	 * @example
	 * await this.install(installer, dir, specs);
	 */
	private async install(installer: LibInstaller, dir: string, specs: readonly ParsedLibSpec[]): Promise<LibEnvResult> {
		const build = installer.relocatable ? `${dir}.tmp-${process.pid}` : dir;
		let reason: string | undefined;
		try {
			await fs.mkdir(build, { recursive: true });
			const failed = await installer.install(build, specs);
			if (failed) {
				reason = this.failureOf(installer, failed);
			} else {
				await this.probe.record(build);
				if (build !== dir) { await this.moveIntoPlace(build, dir, installer, specs); }
			}
		} catch (error) {
			reason = this.thrown(installer, error);
		}
		if (reason === undefined) { return { ok: true, dir }; }
		if (build !== dir) { await this.discard(build); }
		return { ok: false, reason };
	}

	/**
	 * Says what a failed command reported. Its tail is kept, where a resolver puts the useful line,
	 * and standard output counts as much as standard error: maven writes its errors there.
	 *
	 * @param installer - Gives the sentence for a missing tool.
	 * @param outcome - How the command ended.
	 * @returns One sentence.
	 * @example
	 * this.failureOf(installer, outcome); // 'install failed: [ERROR] … was not found'
	 */
	private failureOf(installer: LibInstaller, { errorCode, stderr, stdout, message }: RunOutcome): string {
		if (errorCode === 'ENOENT') { return installer.missingTool; }
		const text = `${stderr}\n${stdout}`.trim();
		const output = text.length <= MAX_OUTPUT ? text : `…${text.slice(-MAX_OUTPUT)}`;
		return `install failed: ${output || message || 'time limit reached'}`;
	}

	/**
	 * Says what went wrong outside a command: a file that cannot be written, or a folder that cannot
	 * be moved.
	 *
	 * @param installer - Gives the sentence for a missing tool.
	 * @param error - What was thrown.
	 * @returns One sentence.
	 * @example
	 * this.thrown(installer, error);
	 */
	private thrown(installer: LibInstaller, error: unknown): string {
		if ((error as NodeJS.ErrnoException | undefined)?.code === 'ENOENT') { return installer.missingTool; }
		return `install failed: ${error instanceof Error ? error.message : JSON.stringify(error)}`;
	}

	/**
	 * Renames a finished build to its place. A folder in the way is either the warm result of a run
	 * that was faster, which wins, or a swept one, which is replaced: taking a swept one for a winner
	 * threw each repair away and kept the broken folder for ever.
	 *
	 * @param build - The finished build.
	 * @param dir - Its place.
	 * @param installer - For the warm probe.
	 * @param specs - For the warm probe.
	 * @returns Resolves when the place holds a usable set, or another run is repairing it.
	 * @example
	 * await this.moveIntoPlace(build, dir, installer, specs);
	 */
	private async moveIntoPlace(
		build: string, dir: string, installer: LibInstaller, specs: readonly ParsedLibSpec[],
	): Promise<void> {
		try {
			await fs.rename(build, dir);
			return;
		} catch (error) {
			const code = (error as NodeJS.ErrnoException).code;
			if (code !== 'ENOTEMPTY' && code !== 'EEXIST') { throw error; }
		}

		if (await this.probe.holds(dir, installer, specs)) { await this.discard(build); return; }

		// The old folder is moved aside first, so the key names nothing only between two renames.
		const stale = `${dir}.stale-${process.pid}`;
		try {
			await fs.rename(dir, stale);
			await fs.rename(build, dir);
		} catch {
			// Another run may have repaired it meanwhile; its folder is as good as this one.
			await this.discard(build);
		} finally {
			await this.discard(stale);
		}
	}

	/**
	 * Removes a folder; a failure of this must not hide the real error.
	 *
	 * @param dir - Folder to remove.
	 * @returns Resolves also when nothing could be removed.
	 * @example
	 * await this.discard(build);
	 */
	private async discard(dir: string): Promise<void> {
		await fs.rm(dir, { recursive: true, force: true }).catch(() => { /* best effort */ });
	}
}
