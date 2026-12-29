import { FunctionSignature } from '../../exercise/function-signature.js';
import type { LiteralWriter } from '../../languages/literal-writer.js';
import type { LibEnvironment } from '../../libs/lib-environment.js';
import type { LiteralPattern } from '../../shared/literal-pattern.js';
import type { LangId } from '../../types/languages.js';
import type { BatchEnvironment, EmittedProgram, EnvContext } from '../environment.js';
import type { CaseOutcome, SentinelProtocol } from '../sentinel-protocol.js';

/**
 * What each function environment receives.
 *
 * Pattern: DTO
 *
 * @example
 * const parts: FunctionEnvParts = { libraries, outcomes: new SentinelProtocol(new SafeJson()), pattern };
 */
export interface FunctionEnvParts {
	readonly libraries: LibEnvironment;
	readonly outcomes: SentinelProtocol;
	readonly pattern: LiteralPattern;
}

/**
 * Grades one function of one language: the candidate is written as its own file, never spliced, and a
 * generated driver calls it once per case. A splice would collide with the solver's own imports, class
 * or `main`. A language gives its file names, its commands, its refusal and its driver.
 *
 * The drivers depend on no library the extension would have to bring. What an exercise declares under
 * `libs:` reaches them as environment variables, never as part of a command.
 *
 * Pattern: Template Method
 *
 * @example
 * new PythonFunctionEnv(new PythonLiterals(), parts).emit(context);
 */
export abstract class FunctionEnv implements BatchEnvironment {
	readonly type = 'call';
	readonly leetcodeTypes = ['function'] as const;
	abstract readonly language: LangId;
	protected abstract readonly candidateFile: string;
	protected abstract readonly driverFile: string;
	protected abstract readonly run: string;
	protected readonly compile?: string;
	/**
	 * Takes how the language writes values, and the shared parts.
	 *
	 * @param literals - How the language writes the values of a case.
	 * @param parts    - Libraries, output parser and pattern escaping.
	 *
	 * @example
	 * new JavaFunctionEnv(new JavaLiterals(new JavaSyntax()), parts);
	 */
	constructor(private readonly literals: LiteralWriter, private readonly parts: FunctionEnvParts) {}

	/**
	 * @param ctx - The run.
	 * @returns The refusal of the language, or `null`.
	 *
	 * @inheritdoc
	 *
	 * @example
	 * env.validate(context);
	 */
	validate(ctx: EnvContext): string | null { return this.refusal(ctx.code, this.nameIn(ctx)); }

	/**
	 * @param ctx - The run; `libDir` is set when libraries were installed for this language.
	 * @returns The two files and the commands, with the library variables when there is a `libDir`.
	 *
	 * @inheritdoc
	 *
	 * @example
	 * env.emit(context).run; // → 'python3 runner.py'
	 */
	emit(ctx: EnvContext): EmittedProgram {
		const base: EmittedProgram = {
			files: [
				{ name: this.candidateFile, content: this.candidate(ctx) },
				{ name: this.driverFile, content: this.driver(this.nameIn(ctx), this.argumentLists(ctx)) },
			],
			...(this.compile === undefined ? {} : { compile: this.compile }),
			run: this.run,
		};
		if (ctx.libDir === undefined) { return base; }
		return { ...this.withLibraries(ctx, ctx.libDir, base), ...this.parts.libraries.forLanguage(this.language, ctx.libDir) };
	}

	/**
	 * @param stdout - What the driver printed.
	 * @returns One outcome per printed case.
	 *
	 * @inheritdoc
	 *
	 * @example
	 * env.parse('__LEET__{"index":0,"actual":"1","ms":0}\n');
	 */
	parse(stdout: string): CaseOutcome[] { return this.parts.outcomes.parse(stdout); }

	/**
	 * Says why the candidate cannot run.
	 *
	 * @param code - The candidate.
	 * @param name - The asked function.
	 * @returns The message for the user, or `null` when the driver can call the candidate.
	 *
	 * @example
	 * this.refusal('', 'twoSum');
	 */
	protected abstract refusal(code: string, name: string): string | null;
	/**
	 * Writes the program that calls the candidate.
	 *
	 * @param name          - The asked function.
	 * @param argumentLists - The arguments of each case as literals, in the order of the suite.
	 * @returns The source of the driver.
	 *
	 * @example
	 * this.driver('twoSum', ['[2, 7], 9']);
	 */
	protected abstract driver(name: string, argumentLists: readonly string[]): string;
	/**
	 * Writes the candidate file.
	 *
	 * @param ctx - The run.
	 * @returns The content of the candidate file; here the code as written.
	 *
	 * @example
	 * this.candidate(context);
	 */
	protected candidate(ctx: EnvContext): string { return `${ctx.code}\n`; }
	/**
	 * Changes the program of a run with libraries. Only a language whose files or commands depend on them
	 * overrides it; the others get them through variables alone.
	 *
	 * @param _ctx    - The run.
	 * @param _libDir - The folder of the installed libraries.
	 * @param base    - The program without libraries.
	 * @returns The program to run.
	 *
	 * @example
	 * this.withLibraries(context, '/cache/x', base);
	 */
	protected withLibraries(_ctx: EnvContext, _libDir: string, base: EmittedProgram): EmittedProgram { return base; }
	/**
	 * Reads the name asked of the run.
	 *
	 * @param ctx - The run.
	 * @returns The function name asked of this language.
	 *
	 * @example
	 * this.nameIn(context); // → 'twoSum'
	 */
	protected nameIn({ parsed, langId }: EnvContext): string { return new FunctionSignature(parsed, langId).name; }
	/**
	 * Makes a name safe inside a pattern.
	 *
	 * @param name - A name from the exercise, on its way into a pattern.
	 * @returns The pattern that matches the name as written.
	 *
	 * @example
	 * this.escape('a.b');
	 */
	protected escape(name: string): string { return this.parts.pattern.escape(name); }
	/**
	 * Writes the arguments of every case.
	 *
	 * @param ctx - The run.
	 * @returns One argument list per case, in the order of `params`.
	 *
	 * @example
	 * this.argumentLists(context); // → ['new int[]{2, 7}, 9']
	 */
	private argumentLists({ parsed, cases }: EnvContext): string[] {
		return cases.map(({ input }) => parsed.params.map(({ name, type }) => this.literals.write(input[name], type)).join(', '));
	}
}
