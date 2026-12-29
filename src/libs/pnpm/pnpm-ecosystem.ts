import * as path from 'node:path';
import type { ProcessRunner } from '../../ports/process-runner.js';
import type { SafeJson } from '../../shared/safe-json.js';
import type { Ecosystem, LibEnvVars } from '../ecosystem.js';
import { PnpmGrammar, type PnpmLibSpec } from './pnpm-grammar.js';
import { PnpmInstaller } from './pnpm-installer.js';

/**
 * The pnpm registry, which serves JavaScript and TypeScript.
 *
 * Pattern: Abstract Factory (concrete)
 *
 * @example
 * const pnpm = new PnpmEcosystem(new NodeProcessRunner(), new SafeJson());
 */
export class PnpmEcosystem implements Ecosystem<PnpmLibSpec> {
	readonly id = 'pnpm';
	readonly grammar = new PnpmGrammar();
	readonly installer: PnpmInstaller;

	/**
	 * Builds the grammar and the installer.
	 * @param processes - Runs pnpm.
	 * @param json - Reads installed manifests.
	 * @example
	 * new PnpmEcosystem(processes, new SafeJson());
	 */
	constructor(processes: ProcessRunner, json: SafeJson) {
		this.installer = new PnpmInstaller(processes, json);
	}

	/**
	 * `NODE_PATH` serves `require`, which the sandbox of the JavaScript driver uses.
	 *
	 * ponytail: it does nothing for a bare ESM `import`. The way out is to link `node_modules` into
	 * the run folder, as a tree exercise does.
	 *
	 * @param dir - An installed folder.
	 * @returns The variables.
	 * @example
	 * pnpm.variables('/cache/pnpm-9f2c');
	 */
	variables(dir: string): LibEnvVars {
		return { env: { NODE_PATH: path.join(dir, 'node_modules') } };
	}
}
