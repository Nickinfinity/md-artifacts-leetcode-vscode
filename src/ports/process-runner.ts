/**
 * How a program is run.
 *
 * Pattern: DTO
 *
 * @example
 * const options: RunOptions = { cwd: '/tmp/leet-1', timeoutMs: 5000 };
 */
export interface RunOptions {
	/** The folder it runs in; without it, the folder of this process. */
	readonly cwd?: string;
	/** Its whole environment: it replaces the one of this process, it is not merged into it. */
	readonly env?: NodeJS.ProcessEnv;
	/** How long it may run, up to 24 days; without it, for ever. */
	readonly timeoutMs?: number;
	/** How much it may write to each of its two outputs; 1 MiB without it. */
	readonly maxOutputBytes?: number;
	/** Its whole standard input. Without it the input stays open and empty. */
	readonly stdin?: string;
}

/**
 * How a program ended, and what it wrote until then.
 *
 * Pattern: DTO
 *
 * @example
 * if (outcome.end === 'not-started') { report(outcome.message); }
 */
export interface RunOutcome {
	/** `failed` is an exit status other than 0, or a signal that the runner did not send. */
	readonly end: 'ok' | 'failed' | 'timeout' | 'output-limit' | 'not-started';
	/** The exit status, or `null` when a signal ended it or it never ran. */
	readonly exitCode: number | null;
	/** The code of the system or of Node, such as `ENOENT`. */
	readonly errorCode?: string;
	/** Untrusted. */
	readonly stdout: string;
	/** Untrusted. */
	readonly stderr: string;
	/** Node's own error message; empty without an error. */
	readonly message: string;
}

/**
 * A program that keeps running, with everything it started: one process group.
 *
 * Pattern: Adapter (target)
 *
 * @example
 * server.onOutput(text => { log += text; });
 */
export interface RunningProcess {
	/** The id of the process, which is the id of its group too; `undefined` when it never started. */
	readonly pid: number | undefined;

	/**
	 * Listens to both outputs. Call it right after `start`: a program whose output nobody takes stops
	 * at some point.
	 *
	 * @param listener - Gets each piece of text as it comes, untrusted.
	 * @returns Nothing.
	 * @example
	 * server.onOutput(text => { log += text; });
	 */
	onOutput(listener: (text: string) => void): void;

	/**
	 * Listens for the end of the process itself; what it started may live on.
	 *
	 * @param listener - Called once, also when it has already ended. Gets Node's error message when the
	 * program could not be started, else an empty text.
	 * @returns Nothing.
	 * @example
	 * server.onEnd(message => { log += message; });
	 */
	onEnd(listener: (message: string) => void): void;

	/**
	 * Ends the whole group: asks with SIGTERM, waits, then forces with SIGKILL.
	 *
	 * @param graceMs - The longest each of the two waits may take, the one after SIGKILL included.
	 * @returns Resolves when the group is gone, at once when it was, or after the second wait.
	 * @example
	 * await server.end(2000);
	 */
	end(graceMs: number): Promise<void>;
}

/**
 * Runs programs from an argument list. No shell reads the arguments, so none of them can become a command.
 *
 * Pattern: Adapter (target)
 *
 * @example
 * const outcome = await processes.run('node', ['--version']);
 */
export interface ProcessRunner {
	/**
	 * Runs a program to its end.
	 *
	 * @param program - Its name on the `PATH`, or its path.
	 * @param args - Its arguments, one word each whatever they hold.
	 * @param options - How to run it.
	 * @returns How it ended. Never rejects: a program that cannot start is `not-started`.
	 * @example
	 * await processes.run('javac', ['Solution.java'], { cwd: folder, timeoutMs: 30_000 });
	 */
	run(program: string, args: readonly string[], options?: RunOptions): Promise<RunOutcome>;

	/**
	 * Starts a program that keeps running, in a process group of its own and without standard input.
	 *
	 * @param program - As in `run`.
	 * @param args - As in `run`.
	 * @param options - Its folder and its whole environment.
	 * @returns The process. Never throws: a program that cannot start tells `onEnd`.
	 * @example
	 * const server = processes.start('node', ['server.js'], { cwd: folder, env });
	 */
	start(
		program: string, args: readonly string[], options: { readonly cwd: string; readonly env: NodeJS.ProcessEnv },
	): RunningProcess;
}
