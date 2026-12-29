import type { RunOutcome } from '../ports/process-runner.js';
import type { ParsedLibSpec } from './lib-spec-grammar.js';

/**
 * Installs accepted libraries of one registry into a folder. `LibCache` is its only caller, and pairs
 * it with the grammar of the same `Ecosystem`, so it only ever gets specs that grammar accepted.
 *
 * Pattern: Strategy
 *
 * @example
 * const failed = await installer.install('/cache/pnpm-9f2c.tmp-41', specs);
 */
export interface LibInstaller<S extends ParsedLibSpec = ParsedLibSpec> {
	/**
	 * Whether a finished install can be built elsewhere and moved into place. `false` for pip: the
	 * scripts of a virtual environment name its folder in their first line, so a moved one is dead.
	 */
	readonly relocatable: boolean;
	/** What to say when the toolchain is not installed at all (`ENOENT`). */
	readonly missingTool: string;

	/**
	 * Names files, not folders, that must all exist for an earlier install to count as warm. macOS
	 * prunes `/var/folders` file by file, so a folder stays while its contents are gone.
	 *
	 * @param specs - The libraries of the folder.
	 * @returns Paths inside the folder.
	 * @example
	 * installer.warmPaths([react]); // ['node_modules/react/package.json']
	 */
	warmPaths(specs: readonly S[]): readonly string[];

	/**
	 * A deeper probe, asked only when every warm path exists, for what a path cannot say.
	 *
	 * @param dir - The folder of the set.
	 * @param specs - The libraries of the folder.
	 * @returns `true` when the install may still be trusted.
	 * @example
	 * await installer.verifyWarm?.(dir, specs);
	 */
	verifyWarm?(dir: string, specs: readonly S[]): Promise<boolean>;

	/**
	 * Runs the whole install into a folder.
	 * @param dir - The folder to install into; it exists.
	 * @param specs - The libraries.
	 * @returns How the command that failed ended, or `undefined` when all went well. A file that
	 * cannot be written rejects.
	 * @example
	 * await installer.install(dir, specs);
	 */
	install(dir: string, specs: readonly S[]): Promise<RunOutcome | undefined>;
}
