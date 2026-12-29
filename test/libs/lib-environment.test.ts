import * as assert from 'node:assert';
import * as path from 'node:path';
import { LibEnvironment } from '../../src/libs/lib-environment.js';
import { LibraryRig } from '../support/library-rig.js';

/** What a program is told about installed libraries. */
suite('lib environment', () => {

	suite('the consumption seam', () => {

		const environment = new LibEnvironment(new LibraryRig().ecosystems);

		test('each ecosystem maps to its own variables', () => {
			assert.deepStrictEqual(environment.forLanguage('javascript', '/c/npm'), {
				env: { NODE_PATH: path.join('/c/npm', 'node_modules') },
			});
			assert.deepStrictEqual(environment.forLanguage('python', '/c/pip'), {
				env: { VIRTUAL_ENV: '/c/pip' }, pathPrepend: path.join('/c/pip', 'bin'),
			});
			assert.deepStrictEqual(environment.forLanguage('rust', '/c/cargo'), {
				env: { CARGO_TARGET_DIR: path.join('/c/cargo', 'target') },
			});
		});

		/**
		 * Setting `CLASSPATH` replaces the implicit current directory, and
		 * `java Runner` would then not find the class it just compiled.
		 */
		test('the java classpath keeps a trailing current-directory entry', () => {
			const { env } = environment.forLanguage('java', '/c/maven');
			assert.strictEqual(
				env.CLASSPATH,
				`${path.join('/c/maven', 'jars', '*')}${path.delimiter}.`,
			);
			assert.ok(env.CLASSPATH.endsWith(`${path.delimiter}.`));
		});

		test('merging several ecosystems joins their PATH prefixes', () => {
			const merged = environment.merged(new Map([['pip', '/c/pip'], ['pnpm', '/c/npm']] as const));

			assert.strictEqual(merged.env.VIRTUAL_ENV, '/c/pip');
			assert.strictEqual(merged.env.NODE_PATH, path.join('/c/npm', 'node_modules'));
			assert.strictEqual(merged.pathPrepend, path.join('/c/pip', 'bin'));
		});

		test('no ecosystem needing a PATH prefix leaves none', () => {
			assert.strictEqual(environment.merged(new Map([['pnpm', '/c/npm']])).pathPrepend, undefined);
		});
	});

	suite('the environment of a run', () => {

		const environment = new LibEnvironment(new LibraryRig().ecosystems);
		const dirs = new Map([['pip', '/c/pip'], ['pnpm', '/c/npm']] as const);
		const inherited = process.env.PATH;
		teardown(() => { process.env.PATH = inherited; });

		test('holds both registries, and PATH is venv, run, then the inherited one', () => {
			process.env.PATH = '/usr/bin';
			const env = environment.forRun(dirs, '/run');

			assert.strictEqual(env.VIRTUAL_ENV, '/c/pip');
			assert.strictEqual(env.NODE_PATH, path.join('/c/npm', 'node_modules'));
			assert.strictEqual(env.PATH, ['/c/pip/bin', path.join('/run', 'node_modules', '.bin'), '/usr/bin'].join(path.delimiter));
		});

		test('a crafted inherited PATH stays last', () => {
			process.env.PATH = `/evil${path.delimiter}/bin`;
			const env = environment.forRun(dirs, '/run');

			assert.ok(env.PATH?.startsWith(`/c/pip/bin${path.delimiter}`), env.PATH);
			assert.ok(env.PATH?.endsWith(`${path.delimiter}/evil${path.delimiter}/bin`), env.PATH);
		});

		test('without libraries it still puts the run’s own .bin first', () => {
			const env = environment.forRun(undefined, '/run');

			assert.ok(env.PATH?.startsWith(path.join('/run', 'node_modules', '.bin') + path.delimiter));
		});
	});
});
