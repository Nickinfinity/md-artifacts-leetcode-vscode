import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { ToolInstaller, type ToolCommand } from '../../src/libs/tool-installer.js';
import type { ParsedLibSpec } from '../../src/libs/lib-spec-grammar.js';
import { ScriptedProcesses } from '../support/scripted-processes.js';

/** An installer of two commands. Pattern: Test Double (stub) */
class TwoStepInstaller extends ToolInstaller<ParsedLibSpec> {
	readonly relocatable = true;
	readonly missingTool = 'first not found';

	warmPaths(): readonly string[] { return []; }

	protected commands(): readonly ToolCommand[] {
		return [{ program: 'first', args: ['a'] }, { program: 'second', args: ['b'] }];
	}
}

suite('tool installer', () => {

	let dir: string;
	setup(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tool-')); });
	teardown(() => { fs.rmSync(dir, { recursive: true, force: true }); });

	test('runs its commands in order, in the folder, with 5 minutes each', async () => {
		const processes = new ScriptedProcesses();

		assert.strictEqual(await new TwoStepInstaller(processes).install(dir, []), undefined);
		assert.deepStrictEqual(processes.calls.map(call => [call.program, ...call.args]), [['first', 'a'], ['second', 'b']]);
		for (const { options } of processes.calls) {
			assert.strictEqual(options.cwd, dir);
			assert.strictEqual(options.timeoutMs, 300_000);
		}
	});

	test('after a failed first command the second never starts', async () => {
		for (const end of ['failed', 'timeout', 'output-limit', 'not-started'] as const) {
			const processes = new ScriptedProcesses(() => ({ end, stderr: 'no' }));

			const failed = await new TwoStepInstaller(processes).install(dir, []);

			assert.deepStrictEqual(processes.calls.map(call => call.program), ['first'], end);
			assert.strictEqual(failed?.end, end);
			assert.strictEqual(failed?.stderr, 'no');
		}
	});
});
