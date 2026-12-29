import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type { ProcessRunner } from '../../ports/process-runner.js';
import { ToolInstaller, type ToolCommand } from '../tool-installer.js';
import type { CargoLibSpec } from './cargo-grammar.js';
import type { CargoManifest } from './cargo-manifest.js';

/** Name of the throwaway program that the pre-build compiles. */
const WARM_PACKAGE = 'leet_warm';
/** Its source: enough to link every crate. */
const WARM_MAIN = 'fn main() {}\n';
/** Where the build output goes, inside the folder of the set. */
export const CARGO_TARGET_SUBDIR = 'target';

/**
 * Installs crates into a throwaway package and **builds** them. A cold build of serde takes minutes,
 * and a solve has no time limit for its compile step, so without a warm `target/` the first solve of a
 * Rust exercise with libraries looks like a hung extension. Only `CARGO_TARGET_DIR` is redirected;
 * `~/.cargo` stays cargo's own.
 *
 * Pattern: Strategy (concrete), Template Method (concrete)
 *
 * @example
 * await new CargoInstaller(processes, new CargoManifest()).install(dir, specs);
 */
export class CargoInstaller extends ToolInstaller<CargoLibSpec> {
	readonly relocatable = true;
	readonly missingTool = 'cargo not found — install Rust to run library-backed Rust exercises';

	/**
	 * Takes what runs cargo and what writes its manifest.
	 * @param processes - Runs cargo.
	 * @param manifest - Writes `Cargo.toml`.
	 * @example
	 * new CargoInstaller(processes, new CargoManifest());
	 */
	constructor(processes: ProcessRunner, private readonly manifest: CargoManifest) {
		super(processes);
	}

	/**
	 * The lock file says resolving ended, the program that building did. A bare `target/` would not: a
	 * sweep takes the files and leaves the folders.
	 *
	 * @returns Both paths.
	 * @example
	 * installer.warmPaths();
	 */
	warmPaths(): readonly string[] {
		return ['Cargo.lock', path.join(CARGO_TARGET_SUBDIR, 'release', WARM_PACKAGE)];
	}

	/** @inheritdoc */
	protected override async prepare(dir: string, specs: readonly CargoLibSpec[]): Promise<void> {
		await fs.mkdir(path.join(dir, 'src'), { recursive: true });
		await fs.writeFile(path.join(dir, 'Cargo.toml'), this.manifest.render(WARM_PACKAGE, specs), 'utf-8');
		await fs.writeFile(path.join(dir, 'src', 'main.rs'), WARM_MAIN, 'utf-8');
	}

	/** @inheritdoc */
	protected commands(dir: string): readonly ToolCommand[] {
		// The environment replaces the one of this process, so cargo keeps its `PATH` only if copied.
		const env = { ...process.env, CARGO_TARGET_DIR: path.join(dir, CARGO_TARGET_SUBDIR) };
		return [
			{ program: 'cargo', args: ['fetch'], env },
			{ program: 'cargo', args: ['build', '--offline', '--release'], env },
		];
	}
}
