import * as path from 'node:path';
import type { LibEcosystem } from '../types/languages.js';
import type { LibEnvVars } from './ecosystem.js';
import type { EcosystemRegistry } from './ecosystem-registry.js';

/**
 * Builds what a program needs to find installed libraries. It is the whole seam: every command of a
 * run stays a fixed text, and a folder reaches it only as the value of a variable.
 *
 * Pattern: Builder
 *
 * @example
 * const env = new LibEnvironment(ecosystems).forRun(dirs, runDir);
 */
export class LibEnvironment {
	/**
	 * Takes the registries.
	 * @param ecosystems - Give the variables of each registry.
	 * @example
	 * new LibEnvironment(ecosystems);
	 */
	constructor(private readonly ecosystems: EcosystemRegistry) {}

	/**
	 * Gives the variables for a program in one language.
	 * @param name - The language of the program.
	 * @param dir - The installed folder of its libraries.
	 * @returns The variables of its registry; none for a language without one.
	 * @example
	 * environment.forLanguage('python', '/cache/pip-9f2c');
	 */
	forLanguage(name: string, dir: string): LibEnvVars {
		return this.ecosystems.forLanguage(name)?.variables(dir) ?? { env: {} };
	}

	/**
	 * For a program that needs more than one registry, such as `pytest` in an exercise that also
	 * declares npm libraries.
	 *
	 * @param dirs - The installed folder of each registry.
	 * @returns All variables, and the `PATH` prefixes joined in the order of `dirs`.
	 * @example
	 * environment.merged(new Map([['pip', '/cache/pip-1'], ['pnpm', '/cache/pnpm-2']]));
	 */
	merged(dirs: ReadonlyMap<LibEcosystem, string>): LibEnvVars {
		const env: Record<string, string> = {};
		const prefixes: string[] = [];
		for (const [id, dir] of dirs) {
			const vars = this.ecosystems.get(id)?.variables(dir);
			Object.assign(env, vars?.env);
			if (vars?.pathPrepend !== undefined) { prefixes.push(vars.pathPrepend); }
		}
		return prefixes.length === 0 ? { env } : { env, pathPrepend: prefixes.join(path.delimiter) };
	}

	/**
	 * The whole environment of a program of a tree exercise: a build check, an `install` and a
	 * `start`. `PATH` is the `bin` of the libraries, then `node_modules/.bin` of the run folder, then
	 * the inherited one, so a declared `tsc` or `pytest` wins over one of the machine.
	 * `node_modules/.bin` is added even when it is not there, which does no harm.
	 *
	 * @param dirs - The installed folder of each registry; `undefined` for a run without libraries.
	 * @param runDir - The folder of the run.
	 * @returns The environment to start the program with.
	 * @example
	 * environment.forRun(dirs, '/tmp/run').PATH; // '/cache/pip-1/bin:/tmp/run/node_modules/.bin:…'
	 */
	forRun(dirs: ReadonlyMap<LibEcosystem, string> = new Map(), runDir: string): NodeJS.ProcessEnv {
		const { env, pathPrepend } = this.merged(dirs);
		const bin = path.join(runDir, 'node_modules', '.bin');
		const prefix = pathPrepend === undefined ? bin : `${pathPrepend}${path.delimiter}${bin}`;
		return { ...process.env, ...env, PATH: `${prefix}${path.delimiter}${process.env.PATH ?? ''}` };
	}
}
