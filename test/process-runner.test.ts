import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import type { ProcessRunner, RunningProcess } from '../src/ports/process-runner.js';
import { NodeProcessRunner } from '../src/process/node-process-runner.js';
import { TemporaryVault } from './support/temporary-vault.js';

const NODE = process.execPath;
/** Tells that it runs, then never ends by itself. */
const STAY = "process.stdout.write('up'); setInterval(() => {}, 1000);";
/** The same, and SIGTERM does not end it. */
const STUBBORN = `process.on('SIGTERM', () => {}); ${STAY}`;

suite('NodeProcessRunner', () => {
	const runner: ProcessRunner = new NodeProcessRunner();
	let folder: TemporaryVault;
	setup(() => { folder = new TemporaryVault(false); });
	teardown(() => folder.remove());

	const start = (code: string, ...args: string[]): RunningProcess =>
		runner.start(NODE, ['-e', code, ...args], { cwd: folder.root, env: process.env });
	/** Waits for the first output, which must hold the text. */
	const said = (child: RunningProcess, text: string): Promise<string> => new Promise((resolve, reject) => {
		let all = '';
		child.onOutput(piece => { all += piece; if (all.includes(text)) { resolve(all); } });
		child.onEnd(message => reject(new Error(`ended before '${text}': ${all}${message}`)));
	});
	const ended = (child: RunningProcess): Promise<string> => new Promise(resolve => { child.onEnd(resolve); });
	const lives = (pid: number): boolean => {
		try { process.kill(pid, 0); return true; } catch { return false; }
	};

	suite('run', () => {
		test('SECURITY: `; touch pwned` is one word of an argument, and no file is touched', async () => {
			const { stdout } = await runner.run('echo', ['; touch pwned'], { cwd: folder.root });
			assert.deepStrictEqual(folder.tree(), []);
			assert.strictEqual(stdout, '; touch pwned\n');
		});

		test('SECURITY: every other shell syntax stays a word too, an empty one included', async () => {
			const hostile = ['; touch pwned', '$(touch pwned)', '`touch pwned`', '&& touch pwned', 'a\nb', '*', ''];
			const outcome = await runner.run(NODE, ['-e', 'console.log(JSON.stringify(process.argv.slice(1)))', '--', ...hostile], { cwd: folder.root });
			assert.deepStrictEqual(folder.tree(), []);
			assert.deepStrictEqual(JSON.parse(outcome.stdout), hostile);
		});

		test('SECURITY: a program name with shell syntax is no command', async () => {
			const outcome = await runner.run('touch pwned; true', [], { cwd: folder.root });
			assert.deepStrictEqual(folder.tree(), []);
			assert.strictEqual(outcome.end, 'not-started');
		});

		test('a success gives both outputs, status 0 and no message', async () => {
			assert.deepStrictEqual(await runner.run(NODE, ['-e', "console.log('out'); console.error('err')"]),
				{ end: 'ok', exitCode: 0, stdout: 'out\n', stderr: 'err\n', message: '' });
		});

		test('a failure gives its status, its outputs and the message of Node', async () => {
			const outcome = await runner.run(NODE, ['-e', "console.log('out'); console.error('err'); process.exitCode = 3"]);
			const { message, ...rest } = outcome;
			assert.deepStrictEqual(rest, { end: 'failed', exitCode: 3, stdout: 'out\n', stderr: 'err\n' });
			assert.match(message, /^Command failed: .*\nerr\n$/s);
		});

		test('a program that a signal ended has failed, not timed out', async () => {
			const { end, exitCode } = await runner.run(NODE, ['-e', "process.kill(process.pid, 'SIGTERM'); setInterval(() => {}, 1000)"], { timeoutMs: 10_000 });
			assert.deepStrictEqual({ end, exitCode }, { end: 'failed', exitCode: null });
		});

		test('a missing program keeps the words of Node', async () => {
			assert.deepStrictEqual(await runner.run('no-such-program', ['a']),
				{ end: 'not-started', exitCode: null, errorCode: 'ENOENT', stdout: '', stderr: '', message: 'spawn no-such-program ENOENT' });
		});

		test('SECURITY: a NUL byte in an argument, a variable or the name starts nothing and does not reject', async () => {
			const outcomes = await Promise.all([
				runner.run(NODE, ['-e', '1', 'a\0b']),
				runner.run(NODE, ['-e', '1'], { env: { A: 'a\0b' } }),
				runner.run('no\0de', []),
			]);
			assert.deepStrictEqual(outcomes.map(({ end, errorCode }) => `${end} ${errorCode}`), Array(3).fill('not-started ERR_INVALID_ARG_VALUE'));
			assert.ok(outcomes.every(({ message }) => message.includes('null bytes')));
		});

		test('the time limit ends it and keeps what it wrote', async () => {
			const { end, exitCode, stdout } = await runner.run(NODE, ['-e', STAY], { timeoutMs: 1500 });
			assert.deepStrictEqual({ end, exitCode, stdout }, { end: 'timeout', exitCode: null, stdout: 'up' });
		});

		test('a program that ends politely at the time limit has still timed out', async () => {
			const { end } = await runner.run(NODE, ['-e', `process.on('SIGTERM', () => process.exit(0)); ${STAY}`], { timeoutMs: 1500 });
			assert.strictEqual(end, 'timeout');
		});

		test('a program that ignores SIGTERM ends too', async function () {
			this.timeout(10_000);
			const { end, stdout } = await runner.run(NODE, ['-e', STUBBORN], { timeoutMs: 1500 });
			assert.deepStrictEqual({ end, stdout }, { end: 'timeout', stdout: 'up' });
		});

		test('a time limit beyond the longest timer of Node does not end it at once', async () => {
			const outcome = await runner.run(NODE, ['-e', "setTimeout(() => console.log('done'), 200)"], { timeoutMs: 2 ** 31 - 1 });
			assert.deepStrictEqual([outcome.end, outcome.stdout], ['ok', 'done\n']);
		});

		test('too much output is no timeout, and what fits is kept', async () => {
			const { end, stdout, message } = await runner.run(NODE, ['-e', `process.stdout.write('x'.repeat(100)); ${STAY}`], { maxOutputBytes: 10, timeoutMs: 10_000 });
			assert.deepStrictEqual({ end, stdout, message }, { end: 'output-limit', stdout: 'x'.repeat(10), message: 'stdout maxBuffer length exceeded' });
		});

		test('the output limit is 1 MiB when nobody names one', async () => {
			const write = (bytes: number): Promise<string> =>
				runner.run(NODE, ['-e', `process.stdout.write('x'.repeat(${bytes}))`]).then(({ end }) => end);
			assert.deepStrictEqual([await write(1024 * 1024), await write(1024 * 1024 + 1)], ['ok', 'output-limit']);
		});

		test('the input reaches it whole', async () => {
			const { stdout } = await runner.run(NODE, ['-e', 'process.stdin.pipe(process.stdout)'], { stdin: 'é\n2' });
			assert.strictEqual(stdout, 'é\n2');
		});

		test('a program that never reads its input does not crash this process', async () => {
			const { end } = await runner.run(NODE, ['-e', 'process.exit(0)'], { stdin: 'x'.repeat(8 * 1024 * 1024) });
			assert.strictEqual(end, 'ok');
		});

		test('it runs in the folder, and the environment replaces the one of this process', async () => {
			const code = 'console.log(JSON.stringify([process.cwd(), process.env.ONLY, process.env.HOME]))';
			const { stdout } = await runner.run(NODE, ['-e', code], { cwd: folder.root, env: { ONLY: 'this' } });
			assert.deepStrictEqual(JSON.parse(stdout), [fs.realpathSync(folder.root), 'this', null]);
		});
	});

	suite('start', () => {
		test('it gives both outputs, and a letter cut in two arrives whole', async () => {
			const code = "process.stderr.write('e'); process.stdout.write(Buffer.from([0xc3])); setTimeout(() => process.stdout.write(Buffer.from([0xa9])), 200)";
			const child = start(code);
			let all = '';
			child.onOutput(piece => { all += piece; });
			assert.strictEqual(await said(child, 'é'), all);
			assert.deepStrictEqual([...all].sort(), ['e', 'é']);
		});

		test('it leads a group that end() ends, whatever it started', async () => {
			const code = `const { pid } = require('child_process').spawn(process.execPath, ['-e', ${JSON.stringify(STAY)}], { stdio: 'ignore' }); process.stdout.write(pid + ';'); setInterval(() => {}, 1000);`;
			const child = start(code);
			const grandchild = Number.parseInt(await said(child, ';'), 10);
			assert.ok(child.pid !== undefined && lives(child.pid) && lives(grandchild));
			await child.end(5000);
			assert.deepStrictEqual([lives(child.pid), lives(grandchild)], [false, false]);
		});

		test('end() also ends what outlived the process itself', async () => {
			const code = `const child = require('child_process').spawn(process.execPath, ['-e', ${JSON.stringify(STAY)}], { stdio: 'ignore' }); child.unref(); process.stdout.write(child.pid + ';');`;
			const child = start(code);
			const text = said(child, ';');
			await ended(child);
			const grandchild = Number.parseInt(await text, 10);
			assert.ok(lives(grandchild));
			await child.end(5000);
			assert.strictEqual(lives(grandchild), false);
		});

		test('end() forces a group that ignores SIGTERM, after the grace', async () => {
			const child = start(STUBBORN);
			await said(child, 'up');
			const from = Date.now();
			await child.end(300);
			assert.ok(Date.now() - from >= 300);
			assert.strictEqual(lives(child.pid!), false);
		});

		test('end() twice, and after its end, does nothing', async () => {
			const child = start(STAY);
			await said(child, 'up');
			await Promise.all([child.end(5000), child.end(5000)]);
			await child.end(5000);
		});

		// The system may give the id of a group that is gone to a new one, which must never be hit.
		for (const [how, code] of [['after end()', STAY], ['after it ended by itself', "process.stdout.write('up')"]] as const) {
			test(`SECURITY: a group that is gone gets no signal any more, ${how}`, async () => {
				const child = start(code);
				await said(child, 'up');
				if (code === STAY) { await child.end(5000); }
				await ended(child);
				const { kill } = process;
				const sent: unknown[] = [];
				process.kill = (...call): true => { sent.push(call); return true; };
				try { await child.end(50); } finally { process.kill = kill; }
				assert.deepStrictEqual(sent, []);
			});
		}

		test('a missing program tells its listener in the words of Node', async () => {
			const child = runner.start('no-such-program', [], { cwd: folder.root, env: process.env });
			assert.strictEqual(child.pid, undefined);
			assert.strictEqual(await ended(child), 'spawn no-such-program ENOENT');
			await child.end(100);
		});

		test('SECURITY: a NUL byte does not throw, and its listener hears of it', async () => {
			const child = runner.start(NODE, ['a\0b'], { cwd: folder.root, env: process.env });
			assert.strictEqual(child.pid, undefined);
			assert.match(await ended(child), /null bytes/);
			await child.end(100);
		});

		test('a listener that comes late still hears the end, once', async () => {
			const child = start('1');
			const heard: string[] = [];
			child.onEnd(message => heard.push(message));
			await ended(child);
			assert.strictEqual(await ended(child), '');
			assert.deepStrictEqual(heard, ['']);
		});
	});
});
