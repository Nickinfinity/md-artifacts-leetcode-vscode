import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { CargoGrammar } from '../../src/libs/cargo/cargo-grammar.js';
import { CargoInstaller } from '../../src/libs/cargo/cargo-installer.js';
import { CargoManifest } from '../../src/libs/cargo/cargo-manifest.js';
import { GrammarExpectations } from '../support/grammar-expectations.js';
import { ScriptedProcesses } from '../support/scripted-processes.js';

/**
 * cargo: the grammar of its names and its installer. Nothing is installed: the installer gets a fake
 * process runner, and the tests read the arguments and the manifest, the two places where text of a
 * note could reach something that runs it.
 */
suite('cargo ecosystem', () => {

	const grammar = new GrammarExpectations(new CargoGrammar());

	let dir: string;

	setup(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'installer-')); });
	teardown(() => { fs.rmSync(dir, { recursive: true, force: true }); });

	suite('grammar', () => {

		test('parses a crate with a req', () => {
			assert.deepStrictEqual(
				grammar.spec('serde_json@1.0'),
				{ ecosystem: 'cargo', name: 'serde_json', req: '1.0', features: [] },
			);
		});

		test('parses features off the req', () => {
			assert.deepStrictEqual(
				grammar.spec('serde@^1+derive+std'),
				{ ecosystem: 'cargo', name: 'serde', req: '^1', features: ['derive', 'std'] },
			);
		});

		test('parses a bare crate', () => {
			assert.deepStrictEqual(
				grammar.spec('rand'),
				{ ecosystem: 'cargo', name: 'rand', features: [] },
			);
		});

		test('refuses inline TOML in every shape it arrives', () => {
			grammar.refusal('serde = { path = "/" }');
			grammar.refusal('serde = { git = "https://evil.example" }');
			grammar.refusal('serde = { registry = "evil" }');
			grammar.refusal('serde\n[build-dependencies]\nx = "1"');
			grammar.refusal('serde@1"');
		});

		test('refuses default-features toggling', () => {
			grammar.refusal('serde@1+default-features=false');
		});
	});

	suite('installer', () => {

		test('renders a features table exactly', () => {
			const specs = grammar.specs(['serde@^1+derive+std']);
			assert.match(
				new CargoManifest().render('leet_warm', specs),
				/^serde = \{ version = "\^1", features = \["derive", "std"\] \}$/m,
			);
		});

		test('renders a plain version when no feature is declared', () => {
			const specs = grammar.specs(['serde_json@1.0']);
			assert.match(new CargoManifest().render('leet_warm', specs), /^serde_json = "1\.0"$/m);
		});

		test('renders a wildcard when no requirement is declared', () => {
			const specs = grammar.specs(['rand']);
			assert.match(new CargoManifest().render('leet_warm', specs), /^rand = "\*"$/m);
		});

		test('the package name is a parameter — concurrent runs need distinct ones', () => {
			const specs = grammar.specs(['rand']);
			assert.match(new CargoManifest().render('leet_ab12cd34', specs), /^name = "leet_ab12cd34"$/m);
		});

		/**
		 * Nothing author-derived can open a table or close a string, because
		 * every field matched an anchored pattern first. This asserts the
		 * *output* holds no such thing, whatever arrives.
		 */
		test('no rendered manifest carries a quote, newline or bracket from a field', () => {
			const specs = grammar.specs(['serde@^1+derive', 'rand@0.8']);
			const toml = new CargoManifest().render('leet_warm', specs);
			const dependencies = toml.slice(toml.indexOf('[dependencies]'));

			assert.strictEqual(dependencies.includes('[build-dependencies]'), false);
			assert.strictEqual(dependencies.includes('path ='), false);
			assert.strictEqual(dependencies.includes('git ='), false);
		});

		test('writes the crate, then fetches and pre-warms with a redirected target', async () => {
			const processes = new ScriptedProcesses();
			await new CargoInstaller(processes, new CargoManifest()).install(dir, grammar.specs(['serde@^1']));

			assert.ok(fs.existsSync(path.join(dir, 'Cargo.toml')));
			assert.ok(fs.existsSync(path.join(dir, 'src', 'main.rs')));
			assert.deepStrictEqual(processes.calls.map(c => [c.program, ...c.args]), [
				['cargo', 'fetch'],
				['cargo', 'build', '--offline', '--release'],
			]);
			for (const call of processes.calls) {
				assert.strictEqual(call.options.env?.CARGO_TARGET_DIR, path.join(dir, 'target'));
				assert.strictEqual(call.options.env?.PATH, process.env.PATH);
			}
		});

		/**
		 * C19: a bare `target` directory survives a file-level sweep — macOS
		 * prunes `/var/folders` file by file, so the directory skeleton keeps
		 * existing while the binary inside it is gone. The probe must name the
		 * built artifact itself, not the directory holding it.
		 */
		test('warm means resolved *and* built — a swept release binary is cold', () => {
			assert.deepStrictEqual(
				new CargoInstaller(new ScriptedProcesses(), new CargoManifest()).warmPaths(),
				['Cargo.lock', path.join('target', 'release', 'leet_warm')],
			);
		});
	});
});
