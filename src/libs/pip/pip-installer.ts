import * as path from 'node:path';
import { ToolInstaller, type ToolCommand } from '../tool-installer.js';
import type { PipLibSpec } from './pip-grammar.js';

/** The interpreter that builds a virtual environment. */
const HOST_PYTHON = 'python3';
/** Its copy inside the environment, which is also the warm probe. */
const VENV_PYTHON = path.join('bin', HOST_PYTHON);

/**
 * Installs pip packages into a virtual environment. Never `pip install --target`, which neither
 * isolates from the system packages nor makes entry points work, and never `activate`: choosing the
 * interpreter is activating.
 *
 * pip is run as `<venv>/bin/python3 -m pip`, never `bin/pip`, whose first line names the folder. For
 * the same reason every console script of a package is dead after a move, so this is built in place.
 *
 * Pattern: Strategy (concrete), Template Method (concrete)
 *
 * @example
 * await new PipInstaller(processes).install(dir, specs);
 */
export class PipInstaller extends ToolInstaller<PipLibSpec> {
	readonly relocatable = false;
	readonly missingTool = 'python3 not found — install Python to run library-backed Python exercises';

	/**
	 * ponytail: the interpreter only. Packages live under `lib/python3.<minor>`, so a path per
	 * requirement would have to guess the minor version; a missing one raises an ImportError that
	 * names it. The way out is `python3 -m pip show <name>`.
	 *
	 * @returns The one path.
	 * @example
	 * installer.warmPaths(); // ['bin/python3']
	 */
	warmPaths(): readonly string[] {
		return [VENV_PYTHON];
	}

	/**
	 * `--clear` is the repair. This runs only for a cold folder, and the cold case of macOS is a sweep
	 * that guts the environment: without it `venv` leaves an existing one as it is, and pip is then
	 * missing for ever. An empty set still builds the environment.
	 *
	 * ponytail: two cold installs of one set clear each other's folder, because this one is not built
	 * aside. The result is a reported failure, never a false success, and the next run repairs it. The
	 * way out is a lock file per folder.
	 *
	 * @param dir - The folder of the environment.
	 * @param specs - The requirements.
	 * @returns The commands.
	 * @example
	 * this.commands(dir, []); // only `python3 -m venv --clear <dir>`
	 */
	protected commands(dir: string, specs: readonly PipLibSpec[]): readonly ToolCommand[] {
		const venv = { program: HOST_PYTHON, args: ['-m', 'venv', '--clear', dir] };
		if (specs.length === 0) { return [venv]; }
		return [venv, {
			program: path.join(dir, VENV_PYTHON),
			args: ['-m', 'pip', 'install', '--no-input', ...specs.map(spec => this.argument(spec))],
		}];
	}

	/**
	 * Built from the checked fields, so a text that was not parsed never becomes an argument.
	 *
	 * @param spec - One requirement.
	 * @returns The one argument, such as `requests[socks]==2.32.3`.
	 * @example
	 * this.argument(numpy); // 'numpy>=2,<3'
	 */
	private argument(spec: PipLibSpec): string {
		const extras = spec.extras.length === 0 ? '' : `[${spec.extras.join(',')}]`;
		return `${spec.name}${extras}${spec.predicates.join(',')}`;
	}
}
