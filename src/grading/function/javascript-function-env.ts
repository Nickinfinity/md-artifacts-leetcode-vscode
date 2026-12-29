import { NodeFunctionEnv } from './node-function-env.js';

/**
 * `function × javascript`: the candidate is written as it is, to `sol.js`.
 *
 * Pattern: Template Method (concrete)
 *
 * @example
 * new JavaScriptFunctionEnv(new JavaScriptLiterals(), parts);
 */
export class JavaScriptFunctionEnv extends NodeFunctionEnv {
	readonly language = 'javascript';
	protected readonly candidateFile = 'sol.js';
	protected readonly reading = ['', "const __src = fs.readFileSync(path.join(__dirname, 'sol.js'), 'utf8');"];
	/**
	 * Hook before the case list.
	 *
	 * @param fn - The asked function.
	 * @returns The load of the candidate, before the case list.
	 *
	 * @example
	 * this.beforeCases('twoSum');
	 */
	protected override beforeCases(fn: string): string[] { return [...this.sandbox(this.candidateFile), '', ...this.lookup('const __fn', fn), '']; }
}
