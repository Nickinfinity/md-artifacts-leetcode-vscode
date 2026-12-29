import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { PipGrammar } from '../../src/libs/pip/pip-grammar.js';
import { PipInstaller } from '../../src/libs/pip/pip-installer.js';
import { GrammarExpectations } from '../support/grammar-expectations.js';
import { ScriptedProcesses } from '../support/scripted-processes.js';

/**
 * pip: the grammar of its names and its installer. Nothing is installed: the installer gets a fake
 * process runner, and the tests read the arguments and the manifest, the two places where text of a
 * note could reach something that runs it.
 */
suite('pip ecosystem', () => {

	const grammar = new GrammarExpectations(new PipGrammar());

	let dir: string;

	setup(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'installer-')); });
	teardown(() => { fs.rmSync(dir, { recursive: true, force: true }); });

	suite('grammar', () => {

		test('parses extras and a predicate', () => {
			assert.deepStrictEqual(
				grammar.spec('requests[socks]==2.32.3'),
				{ ecosystem: 'pip', name: 'requests', extras: ['socks'], predicates: ['==2.32.3'] },
			);
		});

		test('parses a comma-separated predicate pair', () => {
			assert.deepStrictEqual(
				grammar.spec('numpy>=2,<3'),
				{ ecosystem: 'pip', name: 'numpy', extras: [], predicates: ['>=2', '<3'] },
			);
		});

		test('parses a bare name', () => {
			assert.deepStrictEqual(
				grammar.spec('numpy'),
				{ ecosystem: 'pip', name: 'numpy', extras: [], predicates: [] },
			);
		});

		test('refuses an environment marker', () => {
			grammar.refusal('requests; python_version < "3"');
		});

		test('refuses a direct reference and a VCS URL', () => {
			grammar.refusal('numpy @ git+https://evil.example/x.git');
			grammar.refusal('git+https://evil.example/x.git');
		});

		test('refuses a requirements-file form', () => {
			grammar.refusal('-r requirements.txt');
			grammar.refusal('--index-url=https://evil.example');
		});

		test('refuses a path-shaped spec', () => {
			grammar.refusal('./local');
			grammar.refusal('/etc/passwd');
			grammar.refusal('a/../../etc');
		});
	});

	suite('installer', () => {

		/**
		 * `--clear` is not hygiene, it is the repair. `install` runs only when
		 * the entry already read **cold**, and the cold case that actually
		 * happens is a `/var/folders` sweep that guts the venv: measured on a
		 * real cache entry, its marker recorded 878 files and **7** survived,
		 * with `site-packages/pip/__main__.py` among the casualties. Plain
		 * `python -m venv <existing dir>` runs `ensurepip` only when it creates
		 * the environment, so it leaves that wreck exactly as it found it and
		 * the very next step — `<venv>/bin/python3 -m pip` — fails with
		 * *"No module named pip.__main__"*, forever. Five vault artifacts
		 * failed that way, on every run, with no path back except deleting the
		 * directory by hand.
		 */
		test('the venv is created with --clear, so a swept environment is rebuilt rather than reused', async () => {
			const processes = new ScriptedProcesses();
			await new PipInstaller(processes).install(dir, grammar.specs(['numpy>=2,<3']));

			const calls = processes.calls.map(c => ({ program: c.program, args: c.args, env: c.options.env }));
			assert.deepStrictEqual(calls, [
				{ program: 'python3', args: ['-m', 'venv', '--clear', dir], env: undefined },
				{
					program: path.join(dir, 'bin', 'python3'),
					args: ['-m', 'pip', 'install', '--no-input', 'numpy>=2,<3'],
					env: undefined,
				},
			]);
		});

		/**
		 * `bin/pip` is a script whose shebang hard-codes an absolute path;
		 * `-m pip` needs only the interpreter symlink.
		 */
		test('never invokes the pip shim, and never sources activate', async () => {
			const processes = new ScriptedProcesses();
			await new PipInstaller(processes).install(dir, grammar.specs(['numpy']));

			const flat = processes.calls.map(c => [c.program, ...c.args].join(' ')).join('\n');
			assert.ok(!flat.includes(path.join('bin', 'pip')), flat);
			assert.ok(!flat.includes('activate'), flat);
			assert.ok(!flat.includes('--target'), flat);
		});

		test('renders extras and predicates into one argv element', async () => {
			const processes = new ScriptedProcesses();
			await new PipInstaller(processes).install(dir, grammar.specs(['requests[socks]==2.32.3']));
			assert.ok(processes.calls[1].args.includes('requests[socks]==2.32.3'));
		});

		test('no argv element is flag-shaped beyond the literal flags', async () => {
			const processes = new ScriptedProcesses();
			await new PipInstaller(processes).install(dir, grammar.specs(['numpy', 'requests[socks]==2.32.3']));

			// Every flag this installer may emit, spelled out. The guard's job is
			// to catch a **spec-derived** value that happens to look like a flag,
			// so a new literal is added here deliberately and never by widening
			// the predicate.
			const literals = new Set(['-m', '--no-input', '--clear']);
			for (const call of processes.calls) {
				for (const arg of call.args) {
					assert.ok(!arg.startsWith('-') || literals.has(arg), `unexpected flag '${arg}'`);
				}
			}
		});

		test('an empty set still builds the venv, and installs nothing', async () => {
			const processes = new ScriptedProcesses();
			await new PipInstaller(processes).install(dir, []);
			assert.strictEqual(processes.calls.length, 1);
		});

		test('is not relocatable — its console scripts carry absolute shebangs', () => {
			assert.strictEqual(new PipInstaller(new ScriptedProcesses()).relocatable, false);
			assert.deepStrictEqual(new PipInstaller(new ScriptedProcesses()).warmPaths(), [path.join('bin', 'python3')]);
		});
	});
});
