import * as path from 'node:path';
import type { ProcessRunner } from '../../ports/process-runner.js';
import type { Ecosystem, LibEnvVars } from '../ecosystem.js';
import { PipGrammar, type PipLibSpec } from './pip-grammar.js';
import { PipInstaller } from './pip-installer.js';

/**
 * The pip registry, which serves Python.
 *
 * Pattern: Abstract Factory (concrete)
 *
 * @example
 * const pip = new PipEcosystem(new NodeProcessRunner());
 */
export class PipEcosystem implements Ecosystem<PipLibSpec> {
	readonly id = 'pip';
	readonly grammar = new PipGrammar();
	readonly installer: PipInstaller;

	/**
	 * Builds the grammar and the installer.
	 * @param processes - Runs python.
	 * @example
	 * new PipEcosystem(processes);
	 */
	constructor(processes: ProcessRunner) {
		this.installer = new PipInstaller(processes);
	}

	/**
	 * With the `bin` of the environment first on `PATH`, a bare `python3` is its interpreter.
	 *
	 * @param dir - An installed folder.
	 * @returns The variables and the `PATH` prefix.
	 * @example
	 * pip.variables('/cache/pip-9f2c');
	 */
	variables(dir: string): LibEnvVars {
		return { env: { VIRTUAL_ENV: dir }, pathPrepend: path.join(dir, 'bin') };
	}
}
