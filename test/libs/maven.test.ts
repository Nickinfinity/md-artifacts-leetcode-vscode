import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { Html } from 'md-artifacts-client-lib-ts/html';
import { MavenGrammar } from '../../src/libs/maven/maven-grammar.js';
import { MavenInstaller } from '../../src/libs/maven/maven-installer.js';
import { MavenPom } from '../../src/libs/maven/maven-pom.js';
import { GrammarExpectations } from '../support/grammar-expectations.js';
import { ScriptedProcesses } from '../support/scripted-processes.js';

/**
 * maven: the grammar of its names and its installer. Nothing is installed: the installer gets a fake
 * process runner, and the tests read the arguments and the manifest, the two places where text of a
 * note could reach something that runs it.
 */
suite('maven ecosystem', () => {

	const grammar = new GrammarExpectations(new MavenGrammar());

	let dir: string;

	setup(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'installer-')); });
	teardown(() => { fs.rmSync(dir, { recursive: true, force: true }); });

	suite('grammar', () => {

		test('parses a three-part coordinate', () => {
			assert.deepStrictEqual(
				grammar.spec('com.google.guava:guava:33.3.1-jre'),
				{
					ecosystem: 'maven', groupId: 'com.google.guava',
					artifactId: 'guava', version: '33.3.1-jre',
				},
			);
		});

		test('parses optional packaging and classifier', () => {
			assert.deepStrictEqual(
				grammar.spec('org.x:y:1.0:jar:sources'),
				{
					ecosystem: 'maven', groupId: 'org.x', artifactId: 'y',
					version: '1.0', packaging: 'jar', classifier: 'sources',
				},
			);
		});

		test('refuses too few and too many segments', () => {
			grammar.refusal('guava');
			grammar.refusal('com.google:guava');
			grammar.refusal('a:b:c:d:e:f');
		});

		test('refuses the non-reproducible version keywords', () => {
			grammar.refusal('com.x:y:LATEST');
			grammar.refusal('com.x:y:RELEASE');
		});

		/** A segment closing an element would inject a plugin into the pom. */
		test('refuses XML metacharacters in a segment', () => {
			grammar.refusal('com.x:y:</version><plugin>');
			grammar.refusal('com.x:y:1.0"');
			grammar.refusal('com.x:y:1&2');
		});
	});

	suite('installer', () => {

		const installer = new MavenInstaller(new ScriptedProcesses(), new MavenPom(new Html()));

		test('renders exactly one dependency element per coordinate', () => {
			const specs = grammar.specs(['com.google.guava:guava:33.3.1-jre']);
			const pom = new MavenPom(new Html()).render(specs);

			assert.strictEqual(pom.match(/<dependency>/g)?.length, 1);
			assert.match(pom, /<groupId>com\.google\.guava<\/groupId>/);
			assert.match(pom, /<artifactId>guava<\/artifactId>/);
			assert.match(pom, /<version>33\.3\.1-jre<\/version>/);
		});

		test('renders optional packaging and classifier', () => {
			const specs = grammar.specs(['org.x:y:1.0:jar:sources']);
			const pom = new MavenPom(new Html()).render(specs);

			assert.match(pom, /<type>jar<\/type>/);
			assert.match(pom, /<classifier>sources<\/classifier>/);
		});

		/** An artifact must never be able to add a registry to resolve from. */
		test('never emits a repositories element', () => {
			const specs = grammar.specs(['com.google.guava:guava:33.3.1-jre']);
			assert.strictEqual(new MavenPom(new Html()).render(specs).includes('<repositor'), false);
		});

		test('copies dependencies into a flat jars directory', async () => {
			const processes = new ScriptedProcesses();
			await new MavenInstaller(processes, new MavenPom(new Html())).install(dir, grammar.specs(['com.google.guava:guava:33.3.1-jre']));

			assert.deepStrictEqual(processes.calls[0].args, [
				'-q', '-f', path.join(dir, 'pom.xml'), 'dependency:copy-dependencies',
				`-DoutputDirectory=${path.join(dir, 'jars')}`,
			]);
			assert.strictEqual(processes.calls[0].program, 'mvn');
		});

		test('names Maven when the toolchain is missing', () => {
			assert.strictEqual(
				installer.missingTool,
				'mvn not found — install Maven to run library-backed Java exercises',
			);
		});

		/**
		 * C19: a bare `jars/` directory survives a file-level sweep, so the
		 * probe must name the jar file `copy-dependencies` actually writes —
		 * `<artifactId>-<version>.jar` under the plugin's own defaults.
		 */
		test('warm paths name the jar file per coordinate, not the bare directory', () => {
			const specs = grammar.specs(['com.google.guava:guava:33.3.1-jre']);
			assert.deepStrictEqual(
				installer.warmPaths(specs),
				[path.join('jars', 'guava-33.3.1-jre.jar')],
			);
		});

		test('warm path includes the classifier when declared', () => {
			const specs = grammar.specs(['org.x:y:1.0:jar:sources']);
			assert.deepStrictEqual(installer.warmPaths(specs), [path.join('jars', 'y-1.0-sources.jar')]);
		});

		test('one warm path per coordinate, in declaration order', () => {
			const specs = grammar.specs([
				'com.google.guava:guava:33.3.1-jre', 'org.x:y:1.0',
			]);
			assert.deepStrictEqual(
				installer.warmPaths(specs),
				[path.join('jars', 'guava-33.3.1-jre.jar'), path.join('jars', 'y-1.0.jar')],
			);
		});
	});
});
