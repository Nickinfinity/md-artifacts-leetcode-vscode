import { execFile, spawn, type ChildProcess, type ExecFileException } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import type { ProcessRunner, RunningProcess, RunOptions, RunOutcome } from '../ports/process-runner.js';

const DEFAULT_OUTPUT_BYTES = 1024 * 1024;
/** How long a program may go on after the SIGTERM of its time limit before SIGKILL ends it. */
const FORCE_AFTER_MS = 2000;
/** How often `end` looks whether the group is gone. */
const POLL_MS = 25;
/** The longest time limit: a timer of Node beyond 2^31-1 ms fires at once. */
const LONGEST_LIMIT_MS = 2 ** 31 - 1 - FORCE_AFTER_MS;

/**
 * What is known of a started process group.
 *
 * Pattern: DTO
 *
 * @example
 * const group: GroupState = { hasEnded: false, isGone: false };
 */
interface GroupState {
	/** The leader has ended; what it started may live on. */
	hasEnded: boolean;
	/** No process of it was left. Final, because the system may give its id to another group. */
	isGone: boolean;
}

/**
 * `ProcessRunner` over `execFile` and `spawn`. Neither starts a shell.
 *
 * Pattern: Adapter
 *
 * @example
 * const processes: ProcessRunner = new NodeProcessRunner();
 */
export class NodeProcessRunner implements ProcessRunner {
	/** @inheritdoc */
	run(program: string, args: readonly string[], options: RunOptions = {}): Promise<RunOutcome> {
		const limit = options.timeoutMs && Math.min(options.timeoutMs, LONGEST_LIMIT_MS);
		return new Promise(resolve => {
			try {
				const child = execFile(program, [...args], {
					cwd: options.cwd, env: options.env, timeout: limit,
					maxBuffer: options.maxOutputBytes ?? DEFAULT_OUTPUT_BYTES,
				}, (error, stdout, stderr) => {
					clearTimeout(force);
					resolve({ ...this.ending(child, error), stdout, stderr, message: error?.message ?? '' });
				});
				// `execFile` sends SIGTERM once, and a program may ignore it.
				const force = limit ? setTimeout(() => child.kill('SIGKILL'), limit + FORCE_AFTER_MS) : undefined;
				// A program may end without reading its input. Unheard, that EPIPE would end this process.
				child.stdin?.on('error', () => undefined);
				if (options.stdin !== undefined) { child.stdin?.end(options.stdin); }
			} catch (error) {
				// Node refuses some arguments, a NUL byte among them, before it starts anything.
				resolve({ ...this.notStarted(error), stdout: '', stderr: '', message: this.messageOf(error) });
			}
		});
	}

	/** @inheritdoc */
	start(
		program: string, args: readonly string[], options: { readonly cwd: string; readonly env: NodeJS.ProcessEnv },
	): RunningProcess {
		let child: ChildProcess | undefined;
		const group: GroupState = { hasEnded: false, isGone: false };
		const ended = new Promise<string>(resolve => {
			try {
				child = spawn(program, args, {
					cwd: options.cwd, env: options.env, detached: true, stdio: ['ignore', 'pipe', 'pipe'],
				});
				child.on('error', error => resolve(error.message));
				child.on('exit', () => resolve(''));
			} catch (error) {
				resolve(this.messageOf(error));
			}
		});
		const pid = child?.pid;
		void ended.then(() => {
			group.hasEnded = true;
			if (pid !== undefined) { this.isGone(pid, group); }
		});
		return {
			pid,
			onOutput: listener => {
				for (const output of [child?.stdout, child?.stderr]) { output?.setEncoding('utf8').on('data', listener); }
			},
			onEnd: listener => { void ended.then(listener); },
			end: async graceMs => {
				if (pid !== undefined) { await this.endGroup(pid, graceMs, group); }
			},
		};
	}

	/**
	 * Says how a program ended.
	 *
	 * @param child - The program.
	 * @param error - What `execFile` made of its end; `null` for status 0.
	 * @returns The end with its codes.
	 * @example
	 * this.ending(child, null); // { end: 'ok', exitCode: 0 }
	 */
	private ending(child: ChildProcess, error: ExecFileException | null): Pick<RunOutcome, 'end' | 'exitCode' | 'errorCode'> {
		if (child.pid === undefined) { return this.notStarted(error); }
		const exitCode = child.exitCode;
		if (error?.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER') { return { end: 'output-limit', exitCode, errorCode: error.code }; }
		// Before status 0: a program may catch the SIGTERM of its time limit and end politely.
		if (child.killed) { return { end: 'timeout', exitCode }; }
		return { end: error ? 'failed' : 'ok', exitCode };
	}

	/**
	 * Says why a program did not start.
	 *
	 * @param error - What Node threw or reported.
	 * @returns The end with the code of the error, when it has one.
	 * @example
	 * this.notStarted(error); // { end: 'not-started', exitCode: null, errorCode: 'ENOENT' }
	 */
	private notStarted(error: unknown): Pick<RunOutcome, 'end' | 'exitCode' | 'errorCode'> {
		const code = error instanceof Error && 'code' in error ? error.code : undefined;
		return { end: 'not-started', exitCode: null, ...(typeof code === 'string' ? { errorCode: code } : {}) };
	}

	/**
	 * Reads the message of anything thrown.
	 *
	 * @param error - What was thrown.
	 * @returns Its message, or the value as text.
	 * @example
	 * this.messageOf(new Error('no')); // 'no'
	 */
	private messageOf(error: unknown): string {
		return error instanceof Error ? error.message : String(error);
	}

	/**
	 * Ends a process group: SIGTERM, a wait, SIGKILL, a wait.
	 *
	 * @param pid - The leader of the group.
	 * @param graceMs - The longest each wait may take.
	 * @param group - What is known of it.
	 * @returns Resolves when the group is gone, or after the second wait.
	 * @example
	 * await this.endGroup(4711, 2000, group);
	 */
	private async endGroup(pid: number, graceMs: number, group: GroupState): Promise<void> {
		for (const signal of ['SIGTERM', 'SIGKILL'] as const) {
			if (this.isGone(pid, group)) { return; }
			this.signalGroup(pid, signal);
			const deadline = Date.now() + graceMs;
			while (!this.isGone(pid, group) && Date.now() < deadline) { await delay(POLL_MS); }
		}
	}

	/**
	 * Says whether a whole group is gone, and remembers it. It also asks for the end of the leader,
	 * because macOS answers for one that nobody has waited for yet as if it were gone.
	 *
	 * @param pid - The leader of the group.
	 * @param group - What is known of it; `isGone` is set here.
	 * @returns `true` when no process of it is left.
	 * @example
	 * this.isGone(4711, group);
	 */
	private isGone(pid: number, group: GroupState): boolean {
		group.isGone ||= group.hasEnded && !this.signalGroup(pid, 0);
		return group.isGone;
	}

	/**
	 * Sends a signal to a whole group.
	 *
	 * @param pid - The leader of the group.
	 * @param signal - The signal; `0` only asks whether the group lives.
	 * @returns `false` when no process took it.
	 * @example
	 * this.signalGroup(4711, 0);
	 */
	private signalGroup(pid: number, signal: NodeJS.Signals | 0): boolean {
		try {
			return process.kill(-pid, signal);
		} catch {
			return false;
		}
	}
}
