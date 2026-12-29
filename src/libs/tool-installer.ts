import type { ProcessRunner, RunOutcome } from '../ports/process-runner.js';
import type { LibInstaller } from './lib-installer.js';
import type { ParsedLibSpec } from './lib-spec-grammar.js';

/**
 * How long one command of an install may run. It is not the budget of a test run: a cold React
 * toolchain or a cargo build outlives that by far.
 */
const INSTALL_TIMEOUT_MS = 300_000;

/**
 * A program to run for an install, with its arguments and variables. Always a list of arguments, so
 * text from a note reaches a package manager as one inert word.
 *
 * Pattern: DTO
 *
 * @example
 * const fetch: ToolCommand = { program: 'cargo', args: ['fetch'] };
 */
export interface ToolCommand {
	readonly program: string;
	readonly args: readonly string[];
	/** The whole environment; without it, the one of this process. */
	readonly env?: NodeJS.ProcessEnv;
}

/**
 * The frame of every installer: writes what the tool needs, then runs its commands in order until one
 * fails. A `ProcessRunner` never rejects, so each outcome has to be looked at: a command after a
 * failed one would install into a broken folder that then reads warm.
 *
 * Pattern: Template Method
 *
 * @example
 * class PipInstaller extends ToolInstaller<PipLibSpec> { protected commands(dir, specs) { … } }
 */
export abstract class ToolInstaller<S extends ParsedLibSpec> implements LibInstaller<S> {
	abstract readonly relocatable: boolean;
	abstract readonly missingTool: string;

	/**
	 * Takes what runs the commands.
	 * @param processes - Runs the commands.
	 * @example
	 * new PnpmInstaller(new NodeProcessRunner(), new SafeJson());
	 */
	constructor(private readonly processes: ProcessRunner) {}

	/** @inheritdoc */
	abstract warmPaths(specs: readonly S[]): readonly string[];

	/** @inheritdoc */
	async install(dir: string, specs: readonly S[]): Promise<RunOutcome | undefined> {
		await this.prepare(dir, specs);
		for (const { program, args, env } of this.commands(dir, specs)) {
			const outcome = await this.processes.run(program, args, { cwd: dir, env, timeoutMs: INSTALL_TIMEOUT_MS });
			if (outcome.end !== 'ok') { return outcome; }
		}
		return undefined;
	}

	/**
	 * Writes the files that the tool reads. Most need none.
	 *
	 * @param _dir - The folder of the install.
	 * @param _specs - The libraries.
	 * @returns Resolves when they are written.
	 * @example
	 * await this.prepare(dir, specs);
	 */
	protected async prepare(_dir: string, _specs: readonly S[]): Promise<void> { /* nothing to write */ }

	/**
	 * Gives the commands of the install.
	 * @param dir - The folder of the install.
	 * @param specs - The libraries.
	 * @returns The commands, in order; each runs in `dir`.
	 * @example
	 * this.commands(dir, specs);
	 */
	protected abstract commands(dir: string, specs: readonly S[]): readonly ToolCommand[];
}
