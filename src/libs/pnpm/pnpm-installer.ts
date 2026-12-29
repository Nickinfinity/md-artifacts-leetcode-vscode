import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type { ProcessRunner } from '../../ports/process-runner.js';
import type { SafeJson } from '../../shared/safe-json.js';
import { ToolInstaller, type ToolCommand } from '../tool-installer.js';
import type { PnpmLibSpec } from './pnpm-grammar.js';

/**
 * Flags of every install. `append-only` is the reporter for a pipe, where the live one has nothing to
 * redraw.
 *
 * pnpm does not run the install scripts of dependencies, and pnpm 11 ends with an error over that,
 * so `strict-dep-builds=false` keeps a usable install from being reported as failed. Not running them
 * is the point; esbuild needs none, its binary is an optional dependency.
 *
 * ponytail: a package that needs a build step installs incomplete. The way out is a fixed
 * `--allow-build=<pkg>` list here, never one that a note gives.
 */
const PNPM_FLAGS: readonly string[] = ['--reporter=append-only', '--config.strict-dep-builds=false'];

/**
 * Installs npm packages with `pnpm add --dir`, which writes its own manifest, so no text of a note
 * ever reaches one. The tree holds hard links and relative links, so it survives a rename.
 *
 * Pattern: Strategy (concrete), Template Method (concrete)
 *
 * @example
 * await new PnpmInstaller(processes, new SafeJson()).install(dir, specs);
 */
export class PnpmInstaller extends ToolInstaller<PnpmLibSpec> {
	readonly relocatable = true;
	readonly missingTool = 'pnpm not found — install pnpm to run library-backed JavaScript/TypeScript exercises';

	/**
	 * Takes what runs pnpm and what reads manifests.
	 * @param processes - Runs pnpm.
	 * @param json - Reads the manifests of installed packages.
	 * @example
	 * new PnpmInstaller(processes, new SafeJson());
	 */
	constructor(processes: ProcessRunner, private readonly json: SafeJson) {
		super(processes);
	}

	/**
	 * The `package.json` of each package, not its folder: a swept folder stays and then
	 * `require` fails.
	 *
	 * @param specs - The packages.
	 * @returns One path per package.
	 * @example
	 * installer.warmPaths([{ ecosystem: 'pnpm', name: 'react' }]);
	 */
	warmPaths(specs: readonly PnpmLibSpec[]): readonly string[] {
		return specs.map(spec => path.join('node_modules', spec.name, 'package.json'));
	}

	/**
	 * Asks whether every executable that a package declares is still there: a sweep took
	 * `typescript/bin/tsc` and left its `package.json`. A manifest that cannot be read is cold.
	 *
	 * @param dir - The folder of the set.
	 * @param specs - The packages.
	 * @returns `true` when every executable can be reached.
	 * @example
	 * await installer.verifyWarm(dir, specs);
	 */
	async verifyWarm(dir: string, specs: readonly PnpmLibSpec[]): Promise<boolean> {
		for (const spec of specs) {
			const folder = path.join(dir, 'node_modules', spec.name);
			const manifest = await fs.readFile(path.join(folder, 'package.json'), 'utf-8').catch(() => null);
			const parsed = manifest === null ? null : this.json.parse<{ bin?: unknown }>(manifest);
			if (parsed === null) { return false; }

			for (const relative of this.executables(parsed.bin)) {
				// `access` follows links, so a link into a swept store fails like a missing file.
				if (!await fs.access(path.join(folder, relative)).then(() => true, () => false)) { return false; }
			}
		}
		return true;
	}

	/** @inheritdoc */
	protected commands(dir: string, specs: readonly PnpmLibSpec[]): readonly ToolCommand[] {
		if (specs.length === 0) { return []; }
		const names = specs.map(spec => spec.range === undefined ? spec.name : `${spec.name}@${spec.range}`);
		return [{ program: 'pnpm', args: ['add', '--dir', dir, ...PNPM_FLAGS, ...names] }];
	}

	/**
	 * Lists the executables that a manifest declares.
	 * @param bin - The `bin` of a manifest: one path, or a map of name to path.
	 * @returns The paths; none for another shape.
	 * @example
	 * this.executables({ tsc: './bin/tsc' }); // ['./bin/tsc']
	 */
	private executables(bin: unknown): string[] {
		if (typeof bin === 'string') { return [bin]; }
		if (bin === null || typeof bin !== 'object') { return []; }
		return Object.values(bin).filter((value): value is string => typeof value === 'string');
	}
}
