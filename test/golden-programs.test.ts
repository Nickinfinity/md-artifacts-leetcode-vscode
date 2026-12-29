import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { Html } from 'md-artifacts-client-lib-ts/html';
import { resolveStarterCode } from '../src/services/exercise-file.helpers.js';
import { CargoManifest } from '../src/libs/cargo/cargo-manifest.js';
import type { Ecosystem } from '../src/libs/ecosystem.js';
import type { ParsedLibSpec } from '../src/libs/lib-spec-grammar.js';
import { CargoGrammar } from '../src/libs/cargo/cargo-grammar.js';
import { MavenGrammar } from '../src/libs/maven/maven-grammar.js';
import { MavenPom } from '../src/libs/maven/maven-pom.js';
import type { EmittedProgram, TestEnv } from '../src/services/test-envs/env.types.js';
import { javaFunctionEnv } from '../src/services/test-envs/function/java.env.js';
import { javascriptFunctionEnv } from '../src/services/test-envs/function/javascript.env.js';
import { pythonFunctionEnv } from '../src/services/test-envs/function/python.env.js';
import { rustFunctionEnv } from '../src/services/test-envs/function/rust.env.js';
import { typescriptFunctionEnv } from '../src/services/test-envs/function/typescript.env.js';
import { serializeProgramInput } from '../src/services/test-envs/program/input-channel.js';
import { PROGRAM_ENVS, type ProgramPlan } from '../src/services/test-envs/program/make-program-env.js';
import { renderRunnerSource, type RenderCase } from '../src/services/test-envs/project/render.driver.js';
import { LANG_IDS, type LangId, type LibEcosystem } from '../src/types/languages.js';
import type { ProgramChannel, ProgramConfig } from '../src/types/leetcode.types.js';
import { GrammarExpectations } from './support/grammar-expectations.js';
import { LibraryRig } from './support/library-rig.js';
import { ScriptedProcesses } from './support/scripted-processes.js';
import { ExerciseBuilder } from './support/exercise-builder.js';
import { Golden } from './support/golden.js';

/** The literal folders every golden shows instead of a run or cache directory. */
const RUN_DIR = '/run';
const LIB_DIR = '/lib';

/** One function-environment subject: its env, a candidate and the libraries it may declare. */
interface Subject {
	readonly env: TestEnv;
	readonly code: string;
	readonly libs: string[];
}

const SUBJECTS: Record<LangId, Subject> = {
	java: {
		env: javaFunctionEnv, libs: ['com.google.guava:guava:33.3.1-jre'],
		code: 'import java.util.*;\n\npublic int[] twoSum(int[] nums, int target) {\n\treturn new int[] {0, 1};\n}',
	},
	python: {
		env: pythonFunctionEnv, libs: ['numpy>=2,<3'],
		code: 'def twoSum(nums, target):\n    return [0, 1]',
	},
	javascript: {
		env: javascriptFunctionEnv, libs: ['lodash@^4'],
		code: 'function twoSum(nums, target) {\n\treturn [0, 1];\n}',
	},
	rust: {
		env: rustFunctionEnv, libs: ['serde@^1+derive'],
		code: 'fn twoSum(nums: Vec<i32>, target: i32) -> Vec<i32> {\n\tvec![0, 1]\n}',
	},
	typescript: {
		env: typescriptFunctionEnv, libs: ['lodash@^4'],
		code: 'function twoSum(nums: number[], target: number): number[] {\n\treturn [0, 1];\n}',
	},
};

const CHANNELS: readonly ProgramChannel[] = ['argv', 'flags', 'stdin'];

const RENDER_CASES: RenderCase[] = [
	{ index: 0, steps: [{ op: 'click', selector: '#inc' }, { op: 'text', selector: '#count' }] },
	{
		index: 1,
		steps: [
			{ op: 'change', selector: 'input', value: 'a"b\n</script>' },
			{ op: 'count', selector: 'li' },
			{ op: 'attr', selector: 'input', name: 'value' },
			{ op: 'style', selector: 'li', property: 'color' },
		],
	},
];

/** Turns what the code under test produces into golden text. Pattern: Adapter */
class ProgramText {
	/**
	 * @param subject - Language row.
	 * @param libDir  - Library cache folder, or `undefined` for a run without libraries.
	 * @returns Every emitted file with its commands, and the added variables when there are any.
	 *
	 * @example
	 * ProgramText.driver(SUBJECTS.python, '/lib');
	 */
	static driver(subject: Subject, libDir?: string): string {
		const langId = subject.env.language;
		const parsed = new ExerciseBuilder(libDir === undefined ? {} : { libs: { [langId]: subject.libs } }).build();
		const program = subject.env.emit({
			parsed, langId, code: subject.code, cases: parsed.tests,
			...(libDir === undefined ? {} : { libDir }),
		});
		return ProgramText.emitted(program);
	}

	/** @returns The program as sections, file contents byte for byte. @example ProgramText.emitted({ files: [], run: 'x' }); */
	private static emitted(program: EmittedProgram): string {
		const files = program.files.map(file => `===== file ${file.name} =====\n${file.content}\n`);
		return [
			...files,
			'===== commands =====\n',
			`compile: ${program.compile ?? '(none)'}\n`,
			`run: ${program.run}\n`,
			`env: ${JSON.stringify(program.env) ?? '(none)'}\n`,
			`pathPrepend: ${program.pathPrepend ?? '(none)'}\n`,
		].join('');
	}

	/**
	 * @param language - Language of the program env.
	 * @param channel  - Input channel; `flags` also declares named flags.
	 * @returns The plan without and with libraries, each with every case's input as delivered.
	 *
	 * @example
	 * ProgramText.plans('python', 'argv');
	 */
	static plans(language: LangId, channel: ProgramChannel): string {
		const env = PROGRAM_ENVS.find(candidate => candidate.language === language);
		if (env === undefined) { throw new Error(`No program env for ${language}`); }
		const program: ProgramConfig = { channel, ...(channel === 'flags' ? { flags: ['--list', '--goal'] } : {}) };
		const parsed = new ExerciseBuilder().build();
		const names = parsed.params.map(param => param.name);
		const plan = (libDir?: string): object => {
			const emitted: ProgramPlan = env.emit(
				{ parsed, code: SUBJECTS[language].code, program, ...(libDir === undefined ? {} : { libDir }) },
				RUN_DIR,
			);
			return {
				...emitted,
				run: emitted.run.join(' '),
				...(emitted.build === undefined ? {} : { build: emitted.build.join(' ') }),
				inputs: parsed.tests.map(c => serializeProgramInput(emitted.channel, names, emitted.flags, c.input)),
			};
		};
		return `${JSON.stringify({ withoutLibraries: plan(), withLibraries: plan(LIB_DIR) }, null, 2)}\n`;
	}

	/**
	 * @param id  - Registry.
	 * @param raws - Entries to install.
	 * @param dir - Real scratch folder the installer may write into.
	 * @returns Each recorded call: program, arguments, folder and the variables it added.
	 *
	 * @example
	 * await ProgramText.calls('pnpm', ['react'], dir);
	 */
	static async calls(id: LibEcosystem, raws: readonly string[], dir: string): Promise<string> {
		const processes = new ScriptedProcesses();
		const ecosystem = new LibraryRig(processes).ecosystems.get(id);
		assert.ok(ecosystem, id);
		await ecosystem.installer.install(dir, ProgramText.accepted(ecosystem, raws));
		const calls = processes.calls.map(({ program, args, options }) => {
			const added = Object.entries(options.env ?? {}).filter(([name, value]) => value !== process.env[name]);
			return { program, args, folder: options.cwd, added: Object.fromEntries(added) };
		});
		return `${JSON.stringify(calls, null, 2)}\n`;
	}

	/** @returns The raw specs through the registry's own grammar. @example ProgramText.accepted(pip, ['numpy']); */
	private static accepted(ecosystem: Ecosystem, raws: readonly string[]): ParsedLibSpec[] {
		return new GrammarExpectations(ecosystem.grammar).specs(raws);
	}
}

suite('golden: generated programs', () => {
	const golden = new Golden('programs');

	for (const langId of LANG_IDS) {
		const subject = SUBJECTS[langId];
		test(`golden: ${langId} driver`, () => {
			golden.matches(`${langId}-driver.txt`, ProgramText.driver(subject));
		});

		test(`golden: ${langId} driver with libraries`, () => {
			golden.matches(`${langId}-driver-libs.txt`, ProgramText.driver(subject, LIB_DIR));
		});

		// `.txt`, because tsc would compile a stored `.ts`.
		test(`golden: ${langId} starter`, () => {
			golden.matches(`${langId}-starter.txt`, resolveStarterCode(new ExerciseBuilder().build(), langId));
		});

		for (const channel of CHANNELS) {
			test(`golden: ${langId} program, ${channel}`, () => {
				golden.matches(`${langId}-program-${channel}.json`, ProgramText.plans(langId, channel));
			});
		}
	}

	test('golden: render driver, with and without a port', () => {
		const spec = { entry: 'src/App.jsx', cacheDir: LIB_DIR, cases: RENDER_CASES };
		golden.matches('render-driver.js', renderRunnerSource(spec));
		golden.matches('render-driver-port.js', renderRunnerSource({ ...spec, apiPort: 4321 }));
	});

	test('golden: Cargo.toml', () => {
		const specs = new GrammarExpectations(new CargoGrammar()).specs(['serde@^1+derive+std', 'rand']);
		golden.matches('Cargo.toml', new CargoManifest().render('leet_warm', specs));
	});

	test('golden: pom.xml', () => {
		const specs = new GrammarExpectations(new MavenGrammar())
			.specs(['com.google.guava:guava:33.3.1-jre', 'org.x:y:1.0:jar:sources']);
		golden.matches('pom.xml', new MavenPom(new Html()).render(specs));
	});

	suite('installer calls', () => {
		let dir: string;
		setup(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'golden-install-')); });
		teardown(() => { fs.rmSync(dir, { recursive: true, force: true }); });

		const installs: Record<LibEcosystem, readonly string[]> = {
			pnpm: ['react@^19.0.0', '@types/node'],
			pip: ['numpy>=2,<3', 'requests[socks]==2.32.3'],
			cargo: ['serde@^1+derive', 'rand'],
			maven: ['com.google.guava:guava:33.3.1-jre'],
		};

		for (const ecosystem of ['pnpm', 'pip', 'cargo', 'maven'] as const) {
			test(`golden: ${ecosystem} calls`, async () => {
				const text = await ProgramText.calls(ecosystem, installs[ecosystem], dir);
				new Golden('programs', raw => raw.replaceAll(dir, LIB_DIR)).matches(`${ecosystem}-calls.json`, text);
			});
		}
	});
});
