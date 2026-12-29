import { LEET_SENTINEL } from '../../types/constants.js';
import type { EmittedProgram, EnvContext } from '../environment.js';
import { FunctionEnv } from './function-env.js';

/** `import java.util.*;` / `import static java.lang.Math.max;` — line-level detection. */
const IMPORT_RE = /^\s*import\s[\w.* ]+;\s*$/;
/** `package com.example;` */
const PACKAGE_RE = /^\s*package\s[\w. ]+;\s*$/;
/** A top-level type declaration — what the solver must NOT wrap their method in. */
const TYPE_DECL_RE = /^\s*(?:public\s+|final\s+|abstract\s+|sealed\s+)*(?:class|interface|enum|record)\s+\w/m;
/** `static void main(String[] …)` in any spacing. */
const MAIN_RE = /\bstatic\s+void\s+main\s*\(/;

/**
 * `function × java`: the candidate is its own compilation unit. The method is wrapped in
 * `class Solution`, imports are moved above it, and `Runner` calls `Solution.<fn>` per case. So the
 * solver's own imports and helpers never collide with the class or `main` of the driver. Java has no
 * JSON in its standard library, so the driver brings a small writer.
 *
 * Pattern: Template Method (concrete)
 *
 * @example
 * new JavaFunctionEnv(new JavaLiterals(new JavaSyntax()), parts).emit(context).compile; // → 'javac Solution.java Runner.java'
 */
export class JavaFunctionEnv extends FunctionEnv {
	readonly language = 'java';
	protected readonly candidateFile = 'Solution.java';
	protected readonly driverFile = 'Runner.java';
	protected override readonly compile = 'javac Solution.java Runner.java';
	protected readonly run = 'java -cp . Runner';
	/**
	 * @param code - The candidate.
	 * @param fn   - The asked method.
	 * @returns Why a class, a `main` or a missing method cannot run, or `null`.
	 *
	 * @inheritdoc
	 *
	 * @example
	 * this.refusal('class Main {}', 'twoSum');
	 */
	protected refusal(code: string, fn: string): string | null {
		const bodyOnly = this.split(code).body;
		if (TYPE_DECL_RE.test(bodyOnly)) {
			return `Java setup must be a bare method, not a class. Remove the surrounding \`class …\` — the runner wraps your \`${fn}\` method in its own class.`;
		}
		if (MAIN_RE.test(bodyOnly)) {
			return `Java setup must not declare \`main(…)\`. Write only the \`${fn}\` method; the runner supplies the entry point.`;
		}
		if (!new RegExp(String.raw`\b${this.escape(fn)}\s*\(`).test(bodyOnly)) {
			return `Java setup must define a method named \`${fn}\`.`;
		}
		return null;
	}
	/**
	 * A `-cp` on the command line would replace `CLASSPATH`, so the jars would compile in and be missing
	 * at run time; the classpath itself ends in `.` to find `Runner`.
	 *
	 * @param _ctx    - Not read.
	 * @param _libDir - Not read.
	 * @param base    - The program without libraries.
	 * @returns The program that lets the variable govern.
	 *
	 * @example
	 * this.withLibraries(context, '/cache/maven', base).run; // → 'java Runner'
	 */
	protected override withLibraries(_ctx: EnvContext, _libDir: string, base: EmittedProgram): EmittedProgram {
		return { ...base, run: 'java Runner' };
	}
	/**
	 * Writes the candidate file.
	 *
	 * @param ctx - The run.
	 * @returns `Solution.java`: the imports, then the method inside `class Solution`.
	 *
	 * @example
	 * this.candidate(context);
	 */
	protected override candidate(ctx: EnvContext): string {
		const { imports, body } = this.split(ctx.code);
		return [
			...imports,
			imports.length > 0 ? '' : null,
			'class Solution {',
			body,
			'}',
			'',
		].filter(l => l !== null).join('\n');
	}
	/**
	 * Writes the program that calls the candidate.
	 *
	 * @param fn            - The asked method.
	 * @param argumentLists - The arguments of each case as literals.
	 * @returns `Runner.java`, which prints and flushes one line per case.
	 *
	 * @example
	 * this.driver('twoSum', ['new int[]{2, 7}, 9']);
	 */
	protected driver(fn: string, argumentLists: readonly string[]): string {
		const caseRows = argumentLists.map(args => `\t\t__cases.add(() -> Solution.${fn}(${args}));`);
		return [
			'import java.util.*;',
			'import java.util.function.Supplier;',
			'',
			'class Runner {',
			...this.quoteHelper(),
			'',
			...this.jsonHelper(),
			'',
			'\tpublic static void main(String[] args) {',
			'\t\tList<Supplier<Object>> __cases = new ArrayList<>();',
			...caseRows,
			'',
			'\t\tfor (int __i = 0; __i < __cases.size(); __i++) {',
			'\t\t\tlong __t0 = System.nanoTime();',
			'\t\t\ttry {',
			'\t\t\t\tObject __r = __cases.get(__i).get();',
			'\t\t\t\tlong __ms = (System.nanoTime() - __t0) / 1000000L;',
			`\t\t\t\tSystem.out.println(${JSON.stringify(LEET_SENTINEL)} + "{\\"index\\":" + __i + ",\\"actual\\":" + __quote(__json(__r)) + ",\\"ms\\":" + __ms + "}");`,
			'\t\t\t} catch (Throwable __e) {',
			'\t\t\t\tlong __ms = (System.nanoTime() - __t0) / 1000000L;',
			'\t\t\t\tString __m = __e.getMessage() == null ? __e.toString() : __e.getMessage();',
			`\t\t\t\tSystem.out.println(${JSON.stringify(LEET_SENTINEL)} + "{\\"index\\":" + __i + ",\\"error\\":" + __quote(__m) + ",\\"ms\\":" + __ms + "}");`,
			'\t\t\t}',
			'\t\t\tSystem.out.flush();',
			'\t\t}',
			'\t}',
			'}',
			'',
		].join('\n');
	}
	/**
	 * Splits a candidate into the lines that belong above a type declaration and the rest. A stub may open
	 * with `import java.util.*;`, which is not allowed inside a class; a `package` line is dropped.
	 *
	 * @param code - The candidate.
	 * @returns The import lines and the body.
	 *
	 * @example
	 * this.split('import java.util.*;\n\nstatic int f(){return 1;}');
	 */
	private split(code: string): { imports: string[]; body: string } {
		const imports: string[] = [];
		const bodyLines: string[] = [];

		for (const line of code.split('\n')) {
			if (IMPORT_RE.test(line))       { imports.push(line.trim()); }
			else if (PACKAGE_RE.test(line)) { continue; }
			else                            { bodyLines.push(line); }
		}
		while (bodyLines.length > 0 && bodyLines[0].trim() === '') { bodyLines.shift(); }
		return { imports, body: bodyLines.join('\n') };
	}
	/**
	 * Writes the string quoting of the driver.
	 *
	 * @returns The lines of `__quote`, which writes a string as JSON.
	 *
	 * @example
	 * this.quoteHelper();
	 */
	private quoteHelper(): string[] {
		return [
			'\tstatic String __quote(String s) {',
			String.raw`		String r = s.replace("\\", "\\\\").replace("\"", "\\\"");`,
			String.raw`		r = r.replace("\n", "\\n").replace("\r", "\\r").replace("\t", "\\t");`,
			String.raw`		return "\"" + r + "\"";`,
			'\t}',
		];
	}
	/**
	 * The serialiser of the driver. Arrays go through reflection, so `int[]` and `int[][]` are covered, and
	 * never `Arrays.toString`, whose `[0, 1]` would not equal the canonical `[0,1]`.
	 *
	 * @returns The lines of `__json`.
	 *
	 * @example
	 * this.jsonHelper();
	 */
	private jsonHelper(): string[] {
		return [
			'\tstatic String __json(Object o) {',
			'\t\tif (o == null) { return "null"; }',
			'\t\tif (o instanceof String) { return __quote((String) o); }',
			'\t\tif (o instanceof Character) { return __quote(o.toString()); }',
			'\t\tif (o instanceof Boolean) { return o.toString(); }',
			'\t\tif (o instanceof Double || o instanceof Float) {',
			'\t\t\tdouble d = ((Number) o).doubleValue();',
			'\t\t\tif (!Double.isInfinite(d) && !Double.isNaN(d) && d == Math.rint(d)) { return String.valueOf((long) d); }',
			'\t\t\treturn String.valueOf(d);',
			'\t\t}',
			'\t\tif (o instanceof Number) { return o.toString(); }',
			'\t\tif (o.getClass().isArray()) {',
			'\t\t\tStringBuilder sb = new StringBuilder("[");',
			'\t\t\tint n = java.lang.reflect.Array.getLength(o);',
			'\t\t\tfor (int i = 0; i < n; i++) {',
			"\t\t\t\tif (i > 0) { sb.append(','); }",
			'\t\t\t\tsb.append(__json(java.lang.reflect.Array.get(o, i)));',
			'\t\t\t}',
			"\t\t\treturn sb.append(']').toString();",
			'\t\t}',
			'\t\tif (o instanceof Map) {',
			'\t\t\tMap<?, ?> m = (Map<?, ?>) o;',
			'\t\t\tList<Object> ks = new ArrayList<>(m.keySet());',
			'\t\t\tks.sort((a, b) -> String.valueOf(a).compareTo(String.valueOf(b)));',
			'\t\t\tStringBuilder sb = new StringBuilder("{");',
			'\t\t\tfor (int i = 0; i < ks.size(); i++) {',
			"\t\t\t\tif (i > 0) { sb.append(','); }",
			"\t\t\t\tsb.append(__quote(String.valueOf(ks.get(i)))).append(':').append(__json(m.get(ks.get(i))));",
			'\t\t\t}',
			"\t\t\treturn sb.append('}').toString();",
			'\t\t}',
			'\t\tif (o instanceof Iterable) {',
			'\t\t\tStringBuilder sb = new StringBuilder("[");',
			'\t\t\tboolean first = true;',
			'\t\t\tfor (Object e : (Iterable<?>) o) {',
			"\t\t\t\tif (!first) { sb.append(','); }",
			'\t\t\t\tfirst = false;',
			'\t\t\t\tsb.append(__json(e));',
			'\t\t\t}',
			"\t\t\treturn sb.append(']').toString();",
			'\t\t}',
			'\t\treturn __quote(String.valueOf(o));',
			'\t}',
		];
	}
}
