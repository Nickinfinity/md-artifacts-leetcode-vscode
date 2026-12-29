import * as path from 'node:path';
import type { ProcessRunner } from '../../ports/process-runner.js';
import type { Ecosystem, LibEnvVars } from '../ecosystem.js';
import { CargoGrammar, type CargoLibSpec } from './cargo-grammar.js';
import { CARGO_TARGET_SUBDIR, CargoInstaller } from './cargo-installer.js';
import { CargoManifest } from './cargo-manifest.js';

/**
 * The cargo registry, which serves Rust.
 *
 * Pattern: Abstract Factory (concrete)
 *
 * @example
 * const cargo = new CargoEcosystem(new NodeProcessRunner());
 */
export class CargoEcosystem implements Ecosystem<CargoLibSpec> {
	readonly id = 'cargo';
	readonly grammar = new CargoGrammar();
	readonly installer: CargoInstaller;

	/**
	 * Builds the grammar and the installer.
	 * @param processes - Runs cargo.
	 * @example
	 * new CargoEcosystem(processes);
	 */
	constructor(processes: ProcessRunner) {
		this.installer = new CargoInstaller(processes, new CargoManifest());
	}

	/**
	 * The pre-built target, so a run only links.
	 *
	 * @param dir - An installed folder.
	 * @returns The variables.
	 * @example
	 * cargo.variables('/cache/cargo-9f2c');
	 */
	variables(dir: string): LibEnvVars {
		return { env: { CARGO_TARGET_DIR: path.join(dir, CARGO_TARGET_SUBDIR) } };
	}
}
