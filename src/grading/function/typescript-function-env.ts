import type { LiteralWriter } from '../../languages/literal-writer.js';
import type { FunctionEnvParts } from './function-env.js';
import { NodeFunctionEnv } from './node-function-env.js';

/**
 * `function × typescript`: the driver strips the types with `node:module.stripTypeScriptTypes`, no
 * `tsc`. So types are erased and not checked, and syntax that cannot be erased (`enum`, `namespace`,
 * parameter properties) is reported per case with the message of Node.
 *
 * Pattern: Template Method (concrete)
 *
 * @example
 * await new TypeScriptFunctionEnv(new JavaScriptLiterals(), parts, 'v22.17.0').detect(); // → false
 */
export class TypeScriptFunctionEnv extends NodeFunctionEnv {
	readonly language = 'typescript';
	readonly requires = ['TypeScript exercises need Node 22.18 or newer'];
	protected readonly candidateFile = 'sol.ts';
	protected readonly reading = [
		"const { stripTypeScriptTypes } = require('node:module');", '',
		"const __tsSrc = fs.readFileSync(path.join(__dirname, 'sol.ts'), 'utf8');", '',
	];
	protected override readonly beforeCheck = '} else ';
	/**
	 * Takes the Node version besides what every environment takes.
	 *
	 * @param literals    - JavaScript literals.
	 * @param parts       - What each function environment receives.
	 * @param nodeVersion - Version of the Node that runs the program.
	 *
	 * @example
	 * new TypeScriptFunctionEnv(new JavaScriptLiterals(), parts);
	 */
	constructor(literals: LiteralWriter, parts: FunctionEnvParts, private readonly nodeVersion: string = process.version) {
		super(literals, parts);
	}
	/**
	 * The selector lists TypeScript once a `node` answers, which says nothing of its age. Type stripping
	 * needs 22.18 on the 22 line and 23.10 on the 23 line; an unreadable version counts as too old.
	 *
	 * @returns Whether this Node strips types.
	 *
	 * @inheritdoc
	 *
	 * @example
	 * await env.detect();
	 */
	detect(): Promise<boolean> {
		const found = /^v?(\d+)\.(\d+)/.exec(this.nodeVersion);
		if (!found) { return Promise.resolve(false); }
		const [major, minor] = [Number(found[1]), Number(found[2])];
		return Promise.resolve(major > 23 || (major === 23 && minor >= 10) || (major === 22 && minor >= 18));
	}
	/**
	 * Hook after the helpers of the driver.
	 *
	 * @param fn - The asked function.
	 * @returns The load inside `try`, so that a syntax the stripper refuses fails each case.
	 *
	 * @example
	 * this.afterCases('twoSum');
	 */
	protected override afterCases(fn: string): string[] {
		return [
			'let __fn;',
			'let __loadErr = null;',
			'try {',
			'  const __src = stripTypeScriptTypes(__tsSrc);',
			...[...this.sandbox(this.candidateFile), ...this.lookup('__fn', fn)].map(line => `  ${line}`),
			'} catch (__e) {',
			'  __loadErr = __e && __e.message ? __e.message : String(__e);',
			'}',
			'',
			'if (__loadErr !== null) {',
			'  for (let __i = 0; __i < __cases.length; __i++) { __emit({ index: __i, error: __loadErr, ms: 0 }); }',
		];
	}
}
