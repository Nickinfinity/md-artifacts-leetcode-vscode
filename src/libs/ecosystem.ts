import type { LibEcosystem } from '../types/languages.js';
import type { LibInstaller } from './lib-installer.js';
import type { LibSpecGrammar, ParsedLibSpec } from './lib-spec-grammar.js';

/**
 * How a child process is told where libraries are. The `PATH` prefix is apart from the variables,
 * because only the code that starts a process knows the `PATH` it inherits.
 *
 * Pattern: DTO
 *
 * @example
 * const vars: LibEnvVars = { env: { VIRTUAL_ENV: '/cache/pip-9f2c' }, pathPrepend: '/cache/pip-9f2c/bin' };
 */
export interface LibEnvVars {
	/** Variables to lay over the ones of this process. */
	readonly env: Record<string, string>;
	/** A folder to put ahead of the inherited `PATH`. */
	readonly pathPrepend?: string;
}

/**
 * Everything of one package registry: the grammar of its names, its installer and the variables that
 * make an installed folder usable. The id names the tool (`pnpm`, not `npm`).
 *
 * The members are methods and not function properties, so that the four typed ecosystems fit in one
 * list of `Ecosystem` without a cast. The price is that only the installer of an ecosystem may get
 * the specs of its own grammar; `LibCache` is the one place that pairs them.
 *
 * Pattern: Abstract Factory
 *
 * @example
 * const ecosystem: Ecosystem = new PipEcosystem(processes);
 */
export interface Ecosystem<S extends ParsedLibSpec = ParsedLibSpec> {
	readonly id: LibEcosystem;
	readonly grammar: LibSpecGrammar<S>;
	readonly installer: LibInstaller<S>;

	/**
	 * Cache paths reach a child only as variable values, which no shell reads.
	 *
	 * @param dir - An installed folder of this registry.
	 * @returns The variables that make it usable.
	 * @example
	 * ecosystem.variables('/cache/pnpm-9f2c'); // { env: { NODE_PATH: '/cache/pnpm-9f2c/node_modules' } }
	 */
	variables(dir: string): LibEnvVars;
}
