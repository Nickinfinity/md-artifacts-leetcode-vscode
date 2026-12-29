import * as assert from 'node:assert';
import type { EnvContext } from '../../src/grading/environment.js';
import { FunctionEnv } from '../../src/grading/function/function-env.js';
import { LEET_SENTINEL } from '../../src/types/constants.js';
import { BuiltLanguages } from '../support/built-languages.js';
import { ExerciseBuilder } from '../support/exercise-builder.js';

const built = new BuiltLanguages();

/** The smallest function environment. Pattern: Test Double (stub) */
class ProbeEnv extends FunctionEnv {
	readonly language = 'python';
	protected readonly candidateFile = 'sol.py';
	protected readonly driverFile = 'runner.py';
	protected readonly run = 'python3 runner.py';
	protected override readonly compile?: string;

	/** @param compile - Build command, for a compiled language. @example new ProbeEnv('javac X.java'); */
	constructor(compile?: string) {
		super(built.literals('python'), built.parts);
		this.compile = compile;
	}

	/** @returns A refusal for an empty buffer. @example probe.refusal(''); */
	protected refusal(code: string): string | null { return code === '' ? 'empty' : null; }

	/** @returns A fixed driver text. @example probe.driver(); */
	protected driver(): string { return 'DRIVER'; }
}

/**
 * The frame the five function environments share: the call type, the two files, the commands and the
 * output parser.
 */
suite('FunctionEnv', () => {
	const context = (code: string): EnvContext => ({ code, parsed: new ExerciseBuilder().build(), langId: 'python', cases: [] });

	test('carries type "call" and the subclass language', () => {
		const env = new ProbeEnv();
		assert.strictEqual(env.type, 'call');
		assert.strictEqual(env.language, 'python');
		assert.deepStrictEqual(env.leetcodeTypes, ['function']);
	});

	test('emit writes candidate verbatim-ish then the driver, in order', () => {
		assert.deepStrictEqual(new ProbeEnv().emit(context('code here')).files, [
			{ name: 'sol.py', content: 'code here\n' },
			{ name: 'runner.py', content: 'DRIVER' },
		]);
	});

	test('an interpreted language emits no compile step', () => {
		const program = new ProbeEnv().emit(context('x'));
		assert.strictEqual('compile' in program, false);
		assert.strictEqual(program.run, 'python3 runner.py');
	});

	test('a compiled language carries its compile command', () => {
		assert.strictEqual(new ProbeEnv('javac X.java').emit(context('x')).compile, 'javac X.java');
	});

	test('validate delegates to the subclass rule', () => {
		assert.strictEqual(new ProbeEnv().validate(context('')), 'empty');
		assert.strictEqual(new ProbeEnv().validate(context('def f(): ...')), null);
	});

	test('parse recovers sentinel-prefixed case lines', () => {
		const out = new ProbeEnv().parse(`${LEET_SENTINEL}{"index":0,"actual":"1","ms":2}\n`);
		assert.deepStrictEqual(out, [{ index: 0, actual: '1', ms: 2 }]);
	});
});
