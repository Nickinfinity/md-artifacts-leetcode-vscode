import { LEET_SENTINEL } from '../../types/constants.js';
import { FunctionEnv } from './function-env.js';

/**
 * `function × python`: the driver loads `sol.py` with `importlib`, so a `__main__` block of the solver
 * stays quiet.
 *
 * Pattern: Template Method (concrete)
 *
 * @example
 * new PythonFunctionEnv(new PythonLiterals(), parts).emit(context).run; // → 'python3 runner.py'
 */
export class PythonFunctionEnv extends FunctionEnv {
	readonly language = 'python';
	protected readonly candidateFile = 'sol.py';
	protected readonly driverFile = 'runner.py';
	protected readonly run = 'python3 runner.py';
	/**
	 * @param code - The candidate.
	 * @param fn   - The asked function.
	 * @returns Why a function that is not at top level cannot be called, or `null`.
	 *
	 * @inheritdoc
	 *
	 * @example
	 * this.refusal('class A:\n    def f(self): pass', 'f');
	 */
	protected refusal(code: string, fn: string): string | null {
		if (new RegExp(String.raw`^def ${this.escape(fn)}\s*\(`, 'm').test(code)) { return null; }
		return `Python setup must define a top-level function \`def ${fn}(…)\` — not nested inside a class.`;
	}
	/**
	 * Writes the program that calls the candidate.
	 *
	 * @param fn            - The asked function.
	 * @param argumentLists - The arguments of each case as literals.
	 * @returns `runner.py`, which prints and flushes one line per case.
	 *
	 * @example
	 * this.driver('two_sum', ['[2, 7], 9']);
	 */
	protected driver(fn: string, argumentLists: readonly string[]): string {
		const argRows = argumentLists.map(args => `    [${args}],`);
		return [
			'import json as __json_mod',
			'import sys as __sys',
			'import time as __time',
			'import os as __os',
			'import importlib.util as __ilu',
			'',
			'__here = __os.path.dirname(__os.path.abspath(__file__))',
			'__spec = __ilu.spec_from_file_location("sol", __os.path.join(__here, "sol.py"))',
			'__mod = __ilu.module_from_spec(__spec)',
			'__spec.loader.exec_module(__mod)',
			`__fn = getattr(__mod, ${JSON.stringify(fn)})`,
			'',
			'__cases = [',
			...argRows,
			']',
			'',
			'def __canon(v):',
			"    return __json_mod.dumps(v, sort_keys=True, separators=(',', ':'))",
			'',
			'def __emit(obj):',
			`    __sys.stdout.write(${JSON.stringify(LEET_SENTINEL)} + __json_mod.dumps(obj) + "\\n")`,
			'    __sys.stdout.flush()',
			'',
			'for __i, __a in enumerate(__cases):',
			'    __t0 = __time.time()',
			'    try:',
			'        __r = __fn(*__a)',
			'        __emit({"index": __i, "actual": __canon(__r), "ms": int((__time.time() - __t0) * 1000)})',
			'    except Exception as __e:',
			'        __emit({"index": __i, "error": str(__e), "ms": int((__time.time() - __t0) * 1000)})',
			'',
		].join('\n');
	}
}
