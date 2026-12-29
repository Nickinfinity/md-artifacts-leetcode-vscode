import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { gradeProjectDir } from '../src/services/test-envs/project/project.runner.js';
import { parseLeetCode } from '../src/services/leetcode-parser.service.js';
import { LibraryRig } from './support/library-rig.js';
import { ScriptedProcesses, type ProcessEffect } from './support/scripted-processes.js';

/**
 * `project` grading with more than one registry in play.
 *
 * A FastAPI-plus-React exercise is the case that makes per-ecosystem installs
 * worth their keys: unioning the two would install `libs.python: [requests]`
 * from npm, which the name-shape grammar cannot tell from the PyPI one.
 */
suite('project libs — one install per ecosystem', () => {

	let cacheRoot: string;
	let runDir: string;
	const previous = process.env.MD_LEETCODE_LIBCACHE;

	setup(() => {
		cacheRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'multilibs-'));
		runDir = fs.mkdtempSync(path.join(os.tmpdir(), 'multirun-'));
		process.env.MD_LEETCODE_LIBCACHE = cacheRoot;
	});

	teardown(() => {
		if (previous === undefined) { delete process.env.MD_LEETCODE_LIBCACHE; }
		else { process.env.MD_LEETCODE_LIBCACHE = previous; }
		fs.rmSync(cacheRoot, { recursive: true, force: true });
		fs.rmSync(runDir, { recursive: true, force: true });
	});

	/** Records installs and fakes each ecosystem's product, so warm probes pass. */
	function spy() {
		return new ScriptedProcesses(({ args, options }) => {
			const cwd = options.cwd ?? '';
			fs.mkdirSync(path.join(cwd, 'node_modules'), { recursive: true });
			for (const spec of args.filter(a => !a.startsWith('-') && a !== 'add' && a !== cwd)) {
				const name = spec.split('@').filter(Boolean)[0].split(/[<>=[]/)[0];
				fs.mkdirSync(path.join(cwd, 'node_modules', name), { recursive: true });
			}
			fs.mkdirSync(path.join(cwd, 'bin'), { recursive: true });
			fs.writeFileSync(path.join(cwd, 'bin', 'python3'), '', 'utf-8');
		});
	}

	/** A library cache over those processes. */
	function librariesOf(processes: ScriptedProcesses) {
		return new LibraryRig(processes).cache;
	}

	/** A `project` artifact declaring libs for both registries, graded by one build check. */
	function twoRegistryArtifact(): string {
		return [
			'---', 'type: leetcode', 'title: Two registries', 'difficulty: hard', '---',
			'', 'Body.', '',
			'```yaml leetcode',
			'libs:',
			'  python: ["fastapi>=0.115,<0.116"]',
			'  typescript: [react@^19.0.0]',
			'test:',
			'  type: project',
			'  timeoutMs: 10000',
			'  checks:',
			'    - name: app builds',
			'      kind: build',
			'      argv: ["node", "--version"]',
			'```',
			'',
			'## Files',
			'',
			'```typescript path=src/App.tsx role=editable',
			'export default function App() { return null; }',
			'```',
			'',
		].join('\n');
	}

	test('two registries resolve two cache directories', async () => {
		const runner = spy();
		const parsed = parseLeetCode(twoRegistryArtifact());
		await gradeProjectDir(parsed, runDir, { libraries: librariesOf(runner) });

		// pip spends two calls (create the venv, then install into it), so the
		// unit being counted is the cache directory, not the subprocess.
		const roots = [...new Set(
			runner.calls.map(c => path.basename(c.options.cwd ?? '').replace(/\.tmp-\d+$/, '')),
		)];
		assert.deepStrictEqual(
			roots.map(r => r.split('-')[0]).sort(),
			['pip', 'pnpm'],
			`expected one pip and one pnpm environment, got ${JSON.stringify(roots)}`,
		);
	});

	test('each install lands under its own ecosystem’s key', async () => {
		const runner = spy();
		await gradeProjectDir(parseLeetCode(twoRegistryArtifact()), runDir, { libraries: librariesOf(runner) });

		const expected = [
			LibraryRig.folder('pip', ['fastapi>=0.115,<0.116']),
			LibraryRig.folder('pnpm', ['react@^19.0.0']),
		];
		for (const key of expected) {
			assert.ok(
				runner.calls.some(c => c.options.cwd?.startsWith(key)),
				`no install under ${key}; got ${JSON.stringify(runner.calls.map(c => c.options.cwd))}`,
			);
		}
	});

	/**
	 * A write through a link escapes into the shared cache, so only the npm
	 * tree — which a toolchain resolves by walking up from `runDir` — is linked.
	 */
	test('only the npm tree is linked into the run directory', async () => {
		const runner = spy();
		await gradeProjectDir(parseLeetCode(twoRegistryArtifact()), runDir, { libraries: librariesOf(runner) });

		assert.ok(fs.existsSync(path.join(runDir, 'node_modules', 'react')));
		assert.strictEqual(fs.existsSync(path.join(runDir, 'node_modules', 'fastapi')), false);
	});

	test('an install failure in any ecosystem fails every check with its reason', async () => {
		const fails: ProcessEffect = () => ({ end: 'failed', exitCode: 1, stderr: 'registry unreachable' });
		const failing = librariesOf(new ScriptedProcesses(fails));
		const outcomes = await gradeProjectDir(
			parseLeetCode(twoRegistryArtifact()), runDir, { libraries: failing },
		);

		assert.strictEqual(outcomes.length, 1);
		assert.strictEqual(outcomes[0].passed, false);
		assert.match(outcomes[0].detail ?? '', /registry unreachable/);
	});

	test('an artifact declaring no libs installs nothing and links nothing', async () => {
		const runner = spy();
		const bare = twoRegistryArtifact()
			.replace('libs:\n', '')
			.replace('  python: ["fastapi>=0.115,<0.116"]\n', '')
			.replace('  typescript: [react@^19.0.0]\n', '');

		await gradeProjectDir(parseLeetCode(bare), runDir, { libraries: librariesOf(runner) });

		assert.deepStrictEqual(runner.calls, []);
		assert.strictEqual(fs.existsSync(path.join(runDir, 'node_modules')), false);
	});
});
