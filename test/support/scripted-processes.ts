import type { ProcessRunner, RunningProcess, RunOptions, RunOutcome } from '../../src/ports/process-runner.js';

/** One recorded call of `run`. Pattern: DTO */
export interface ProcessCall {
	readonly program: string;
	readonly args: readonly string[];
	readonly options: RunOptions;
}

/**
 * What a test makes of a call: files to write, and how the program ended when not well.
 *
 * Pattern: Strategy (role interface)
 */
export type ProcessEffect = (call: ProcessCall) => Partial<RunOutcome> | void | Promise<Partial<RunOutcome> | void>;

/**
 * A `ProcessRunner` that starts nothing: it records each call and plays the effect of the test. An
 * effect that throws rejects `run`, which the real runner never does.
 *
 * Pattern: Test Double (fake)
 *
 * @example
 * const processes = new ScriptedProcesses(() => ({ end: 'failed', exitCode: 1 }));
 */
export class ScriptedProcesses implements ProcessRunner {
	/** Every call, in order. */
	readonly calls: ProcessCall[] = [];

	/** @param effect - Plays what the program would do; by default it ends well without a word. */
	constructor(private readonly effect: ProcessEffect = () => undefined) {}

	/** @inheritdoc */
	async run(program: string, args: readonly string[], options: RunOptions = {}): Promise<RunOutcome> {
		const call: ProcessCall = { program, args, options };
		this.calls.push(call);
		const outcome = await this.effect(call);
		return { end: 'ok', exitCode: 0, stdout: '', stderr: '', message: '', ...outcome };
	}

	/** @inheritdoc */
	start(): RunningProcess {
		throw new Error('ScriptedProcesses starts no running program');
	}
}
