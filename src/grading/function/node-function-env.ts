import { LEET_SENTINEL } from '../../types/constants.js';
import { LANGUAGES } from '../../types/languages.js';
import { FunctionEnv } from './function-env.js';

/**
 * The driver that JavaScript and TypeScript share: it reads the candidate, runs it in a fresh `vm`
 * context, takes the function from there and prints the canonical form of each result.
 *
 * Pattern: Template Method
 *
 * @example
 * new JavaScriptFunctionEnv(new JavaScriptLiterals(), parts).emit(context).run; // → 'node runner.js'
 */
export abstract class NodeFunctionEnv extends FunctionEnv {
	protected readonly driverFile = 'runner.js';
	protected readonly run = 'node runner.js';
	/**
	 * Text before the check that the function exists.
	 */
	protected readonly beforeCheck: string = '';
	/**
	 * The lines that read the candidate file.
	 */
	protected abstract readonly reading: readonly string[];
	/**
	 * @param code - The candidate.
	 * @param fn   - The asked function.
	 * @returns Why a buffer that never names the function cannot run, or `null`.
	 *
	 * @inheritdoc
	 *
	 * @example
	 * this.refusal('const x = 1;', 'twoSum');
	 */
	protected refusal(code: string, fn: string): string | null {
		if (new RegExp(String.raw`\b${this.escape(fn)}\b`).test(code)) { return null; }
		return `${LANGUAGES[this.language].displayName} setup must define \`${fn}\` (as a function, const, or export).`;
	}
	/**
	 * Writes the program that calls the candidate.
	 *
	 * @param fn            - The asked function.
	 * @param argumentLists - The arguments of each case as literals.
	 * @returns `runner.js`.
	 *
	 * @example
	 * this.driver('twoSum', ['[2, 7], 9']);
	 */
	protected driver(fn: string, argumentLists: readonly string[]): string {
		const notDefined = `${fn} is not defined`;
		return [
			"const fs = require('fs');",
			"const vm = require('vm');",
			"const path = require('path');",
			...this.reading,
			...this.beforeCases(fn),
			'const __cases = [',
			...argumentLists.map(args => `  [${args}],`),
			'];',
			'',
			'function __canon(v) {',
			"  if (v === null || v === undefined) { return 'null'; }",
			"  if (Array.isArray(v)) { return '[' + v.map(__canon).join(',') + ']'; }",
			"  if (typeof v === 'object') {",
			'    const keys = Object.keys(v).sort();',
			"    return '{' + keys.map(function (k) { return JSON.stringify(k) + ':' + __canon(v[k]); }).join(',') + '}';",
			'  }',
			'  return JSON.stringify(v);',
			'}',
			'',
			'function __emit(obj) {',
			`  console.log(${JSON.stringify(LEET_SENTINEL)} + JSON.stringify(obj));`,
			'}',
			'',
			...this.afterCases(fn),
			`${this.beforeCheck}if (typeof __fn !== 'function') {`,
			`  for (let __i = 0; __i < __cases.length; __i++) { __emit({ index: __i, error: ${JSON.stringify(notDefined)}, ms: 0 }); }`,
			'} else {',
			'  for (let __i = 0; __i < __cases.length; __i++) {',
			'    const __t0 = Date.now();',
			'    try {',
			'      const __r = __fn.apply(null, __cases[__i]);',
			'      __emit({ index: __i, actual: __canon(__r), ms: Date.now() - __t0 });',
			'    } catch (__e) {',
			'      const __msg = __e && __e.message ? __e.message : String(__e);',
			'      __emit({ index: __i, error: __msg, ms: Date.now() - __t0 });',
			'    }',
			'  }',
			'}',
			'',
		].join('\n');
	}
	/**
	 * Hook before the case list.
	 *
	 * @param _fn - The asked function.
	 * @returns Lines that load the candidate before the case list; none here.
	 *
	 * @example
	 * this.beforeCases('twoSum');
	 */
	protected beforeCases(_fn: string): string[] { return []; }
	/**
	 * Hook after the helpers of the driver.
	 *
	 * @param _fn - The asked function.
	 * @returns Lines that load the candidate once `__emit` exists, to report a load error per case; none here.
	 *
	 * @example
	 * this.afterCases('twoSum');
	 */
	protected afterCases(_fn: string): string[] { return []; }
	/**
	 * Runs the candidate source apart from the driver.
	 *
	 * @param source - The candidate file, for stack traces.
	 * @returns Lines that run `__src` in a fresh context.
	 *
	 * @example
	 * this.sandbox('sol.js');
	 */
	protected sandbox(source: string): string[] {
		return [
			'const __sandbox = { module: { exports: {} }, exports: {}, console, require, process };',
			'__sandbox.global = __sandbox;',
			'vm.createContext(__sandbox);',
			`vm.runInContext(__src, __sandbox, { filename: '${source}' });`,
		];
	}
	/**
	 * Takes the function out of the sandbox.
	 *
	 * @param target - What receives the function, a declaration or a name.
	 * @param fn     - The asked function.
	 * @returns Lines that take the function out of the context, also from `module.exports`.
	 *
	 * @example
	 * this.lookup('const __fn', 'twoSum');
	 */
	protected lookup(target: string, fn: string): string[] {
		return [
			`${target} = __sandbox[${JSON.stringify(fn)}]`,
			`  || __sandbox.module.exports[${JSON.stringify(fn)}]`,
			"  || (typeof __sandbox.module.exports === 'function' ? __sandbox.module.exports : undefined);",
		];
	}
}
