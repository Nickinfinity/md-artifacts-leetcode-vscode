import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { resolveStarterCode } from '../src/services/exercise-file.helpers.js';
import { cargoInstaller, renderCargoToml } from '../src/services/libs/cargo.installer.js';
import type { LibEcosystem, LibInstaller, ParsedLibSpec, RunArgv } from '../src/services/libs/lib-ecosystem.js';
import { mavenInstaller, renderPomXml } from '../src/services/libs/maven.installer.js';
import { pipInstaller } from '../src/services/libs/pip.installer.js';
import { pnpmInstaller } from '../src/services/libs/pnpm.installer.js';
import type { EmittedProgram, TestEnv } from '../src/services/test-envs/env.types.js';
import { javaFunctionEnv } from '../src/services/test-envs/function/java.env.js';
import { javascriptFunctionEnv } from '../src/services/test-envs/function/javascript.env.js';
import { pythonFunctionEnv } from '../src/services/test-envs/function/python.env.js';
import { rustFunctionEnv } from '../src/services/test-envs/function/rust.env.js';
import { typescriptFunctionEnv } from '../src/services/test-envs/function/typescript.env.js';
import { serializeProgramInput } from '../src/services/test-envs/program/input-channel.js';
import { PROGRAM_ENVS, type ProgramPlan } from '../src/services/test-envs/program/make-program-env.js';
import { renderRunnerSource, type RenderCase } from '../src/services/test-envs/project/render.driver.js';
import { LANG_IDS, type LangId } from '../src/types/languages.js';
import type { ProgramChannel, ProgramConfig } from '../src/types/leetcode.types.js';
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
	 * @param install - One installer bound to its specs.
	 * @param dir     - Real scratch folder the installer may write into.
	 * @returns Each recorded call: program, arguments, folder and the variables it added.
	 *
	 * @example
	 * await ProgramText.calls(INSTALLS.pnpm, dir);
	 */
	static async calls(install: Install, dir: string): Promise<string> {
		const calls: object[] = [];
		const run: RunArgv = async (file, args, cwd, env) => {
			const added = Object.entries(env ?? {}).filter(([name, value]) => value !== process.env[name]);
			calls.push({ program: file, args, folder: cwd, added: Object.fromEntries(added) });
		};
		await install(dir, run);
		return `${JSON.stringify(calls, null, 2)}\n`;
	}

	/** @returns The raw specs through the installer's own grammar. @example ProgramText.specs(pipInstaller, ['numpy']); */
	static specs<S extends ParsedLibSpec>(installer: LibInstaller<S>, raws: readonly string[]): S[] {
		return raws.map(raw => {
			const result = installer.parseSpec(raw);
			if (!result.ok) { throw new Error(result.reason); }
			return result.spec;
		});
	}

	/** @returns The installer bound to its specs. @example ProgramText.install(pipInstaller, ['numpy']); */
	static install<S extends ParsedLibSpec>(installer: LibInstaller<S>, raws: readonly string[]): Install {
		return (dir, run) => installer.install(dir, ProgramText.specs(installer, raws), run);
	}
}

/** One installer bound to the specs it is asked to install. */
type Install = (dir: string, run: RunArgv) => Promise<void>;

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
		const specs = ProgramText.specs(cargoInstaller, ['serde@^1+derive+std', 'rand']);
		golden.matches('Cargo.toml', renderCargoToml('leet_warm', specs));
	});

	test('golden: pom.xml', () => {
		const specs = ProgramText.specs(mavenInstaller, ['com.google.guava:guava:33.3.1-jre', 'org.x:y:1.0:jar:sources']);
		golden.matches('pom.xml', renderPomXml(specs));
	});

	suite('installer calls', () => {
		let dir: string;
		setup(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'golden-install-')); });
		teardown(() => { fs.rmSync(dir, { recursive: true, force: true }); });

		const installs: Record<LibEcosystem, Install> = {
			pnpm: ProgramText.install(pnpmInstaller, ['react@^19.0.0', '@types/node']),
			pip: ProgramText.install(pipInstaller, ['numpy>=2,<3', 'requests[socks]==2.32.3']),
			cargo: ProgramText.install(cargoInstaller, ['serde@^1+derive', 'rand']),
			maven: ProgramText.install(mavenInstaller, ['com.google.guava:guava:33.3.1-jre']),
		};

		for (const [ecosystem, install] of Object.entries(installs)) {
			test(`golden: ${ecosystem} calls`, async () => {
				const text = await ProgramText.calls(install, dir);
				new Golden('programs', raw => raw.replaceAll(dir, LIB_DIR)).matches(`${ecosystem}-calls.json`, text);
			});
		}
	});
});
