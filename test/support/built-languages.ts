import * as assert from 'node:assert';
import type { BatchEnvironment } from '../../src/grading/environment.js';
import type { FunctionEnvParts } from '../../src/grading/function/function-env.js';
import { TypeScriptFunctionEnv } from '../../src/grading/function/typescript-function-env.js';
import { SentinelProtocol } from '../../src/grading/sentinel-protocol.js';
import { FunctionSignature } from '../../src/exercise/function-signature.js';
import type { LanguageSupport } from '../../src/languages/language-support.js';
import type { LiteralWriter } from '../../src/languages/literal-writer.js';
import { functionEnvs, languages } from '../../src/services/languages.js';
import { libEnvironment } from '../../src/services/libraries.js';
import { LiteralPattern } from '../../src/shared/literal-pattern.js';
import { SafeJson } from '../../src/shared/safe-json.js';
import type { LangId } from '../../src/types/languages.js';
import type { ParsedLeetCode } from '../../src/types/leetcode.types.js';
import { ExerciseBuilder } from './exercise-builder.js';

/**
 * What `services/languages.ts` built, for the suites: each lookup fails the test when a language has
 * no object.
 *
 * Pattern: Facade
 *
 * @example
 * new BuiltLanguages().env('java').emit(context);
 */
export class BuiltLanguages {
	/** Text that would end a literal and run, if a writer let it. */
	static readonly HOSTILE = '"); System.exit(1); // \\u0022; x\n\'"`';

	/** What each function environment receives, for a suite that builds one itself. */
	readonly parts: FunctionEnvParts = {
		libraries: libEnvironment, outcomes: new SentinelProtocol(new SafeJson()), pattern: new LiteralPattern(),
	};

	/** @returns The function environment of the language. @example built.env('rust'); */
	env(language: LangId): BatchEnvironment {
		const found = functionEnvs.find(env => env.language === language);
		assert.ok(found, language);
		return found;
	}

	/** @returns The literals and starter code of the language. @example built.support('java').literals; */
	support(language: LangId): LanguageSupport {
		const found = languages.find(language);
		assert.ok(found, language);
		return found;
	}

	/** @returns The literal writer of the language. @example built.literals('rust').write([]); */
	literals(language: LangId): LiteralWriter { return this.support(language).literals; }

	/** @returns The starter code of the exercise. @example built.starter(parsed, 'java'); */
	starter(parsed: ParsedLeetCode, language: LangId): string {
		return this.support(language).starter.write(new FunctionSignature(parsed, language));
	}

	/** @returns What the TypeScript environment answers on that Node version. @example await built.detects('v22.18.0'); */
	async detects(version: string): Promise<boolean> {
		const env = new TypeScriptFunctionEnv(this.literals('typescript'), this.parts, version);
		return env.detect();
	}

	/**
	 * Fails unless a hostile string given as a case is the given literal and changes nothing else in
	 * the emitted files.
	 *
	 * @param language - Language under test.
	 * @param literal  - How the language has to write `HOSTILE`, typed by hand in the suite.
	 *
	 * @example
	 * built.assertStaysInLiteral('java', '"\\"…"');
	 */
	assertStaysInLiteral(language: LangId, literal: string): void {
		const parsed = new ExerciseBuilder({ functionName: 'f', params: [{ name: 's', type: 'string' }] }).build();
		const env = this.env(language);
		const written = (text: string): string => env.emit({
			parsed, langId: language, code: '', cases: [{ input: { s: text }, expected: 0 }],
		}).files.map(file => file.content).join('\n');
		const benign = this.literals(language).write('benign');
		const hostile = written(BuiltLanguages.HOSTILE);
		assert.strictEqual(hostile.split(literal).length, 2, hostile);
		assert.strictEqual(hostile.replace(literal, () => benign), written('benign'));
	}
}
