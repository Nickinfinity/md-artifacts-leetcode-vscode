import { LEET_SENTINEL } from '../../types/constants.js';
import type { LiteralWriter } from '../../languages/literal-writer.js';
import type { EmittedProgram, EnvContext } from '../environment.js';
import { FunctionEnv, type FunctionEnvParts } from './function-env.js';
import type { RustCargoLayout } from './rust-cargo-layout.js';

/**
 * A legal Rust identifier. The name goes straight into `solution::<fn>(…)` of a driver that is run.
 * The check for a top-level `fn` would break such a name too, by accident; it is refused here on
 * purpose, so that a later change there cannot turn a hostile `functions:` override into code.
 */
const RUST_IDENT_RE = /^[A-Za-z_]\w*$/;

/**
 * `function × rust`: `runner.rs` declares `mod solution;`, so one `rustc` call builds both files and the
 * solver's own `use`s and helpers survive. A private `fn` is not visible from the driver, so a leading
 * `fn <name>` becomes `pub fn`; asking the solver for `pub` would be a rule the driver invented.
 *
 * No serde: results are written by a small trait in the driver, not by `{:?}`, which puts `", "` between
 * the elements of a `Vec` and has no order for a `HashMap`. The comparison is of exact text. Structs and
 * enums are not covered.
 *
 * Pattern: Template Method (concrete)
 *
 * @example
 * new RustFunctionEnv(new RustLiterals(), parts, layout).emit(context).run; // → './runner'
 */
export class RustFunctionEnv extends FunctionEnv {
	readonly language = 'rust';
	protected readonly candidateFile = 'solution.rs';
	protected readonly driverFile = 'runner.rs';
	protected override readonly compile = 'rustc -O runner.rs -o runner';
	protected readonly run = './runner';
	/**
	 * Takes the Cargo layout besides what every environment takes.
	 *
	 * @param literals - Rust literals.
	 * @param parts    - What each function environment receives.
	 * @param cargo    - The program of a run with libraries.
	 *
	 * @example
	 * new RustFunctionEnv(new RustLiterals(), parts, new RustCargoLayout(new CargoGrammar(), new CargoManifest()));
	 */
	constructor(literals: LiteralWriter, parts: FunctionEnvParts, private readonly cargo: RustCargoLayout) { super(literals, parts); }
	/**
	 * @param code - The candidate.
	 * @param fn   - The asked function.
	 * @returns Why the name is no identifier or no top-level `fn` has it, or `null`.
	 *
	 * @inheritdoc
	 *
	 * @example
	 * this.refusal('impl A { fn f() {} }', 'f');
	 */
	protected refusal(code: string, fn: string): string | null {
		if (!RUST_IDENT_RE.test(fn)) { return `Rust function name \`${fn}\` is not a legal Rust identifier.`; }
		if (!new RegExp(String.raw`^(?:pub\s+)?fn\s+${this.escape(fn)}\s*\(`, 'm').test(code)) {
			return `Rust setup must define a top-level \`fn ${fn}(…)\` — not a method inside an \`impl\` block.`;
		}
		return null;
	}
	/**
	 * Every line-start `fn <name>` is rewritten, not the first alone: one inside a comment must not take
	 * the place of the real definition.
	 *
	 * @param ctx - The run.
	 * @returns `solution.rs`.
	 *
	 * @example
	 * this.candidate(context); // → 'pub fn f(x: i32) -> i32 { x }\n'
	 */
	protected override candidate(ctx: EnvContext): string {
		const fn = this.nameIn(ctx);
		const definition = new RegExp(String.raw`^fn\s+${this.escape(fn)}\b`, 'gm');
		const published = `pub fn ${fn}`;
		return `${ctx.code.replace(definition, published)}\n`;
	}
	/**
	 * Changes what a run with libraries needs changed.
	 *
	 * @param ctx    - The run.
	 * @param libDir - The folder of the installed crates.
	 * @param base   - The `rustc` program.
	 * @returns A Cargo project, since linking a crate takes one.
	 *
	 * @example
	 * this.withLibraries(context, '/cache/cargo', base);
	 */
	protected override withLibraries(ctx: EnvContext, libDir: string, base: EmittedProgram): EmittedProgram {
		return this.cargo.project(ctx, libDir, base);
	}
	/**
	 * Writes the program that calls the candidate.
	 *
	 * @param fn            - The asked function.
	 * @param argumentLists - The arguments of each case as literals.
	 * @returns `runner.rs`, one block per case: the result types differ by exercise, so no list of closures.
	 *
	 * @example
	 * this.driver('two_sum', ['vec![2, 7], 9']);
	 */
	protected driver(fn: string, argumentLists: readonly string[]): string {
		const caseBlocks = argumentLists.map((args, i) => this.caseBlock(fn, args, i));
		return [
			'mod solution;',
			'',
			'use std::collections::HashMap;',
			'use std::io::{self, Write};',
			'use std::panic::{self, AssertUnwindSafe};',
			'use std::time::Instant;',
			'',
			...this.quoteHelper(),
			'',
			...this.leetJsonHelper(),
			'',
			...this.panicMessageHelper(),
			'',
			'fn main() {',
			'\tpanic::set_hook(Box::new(|_| {}));',
			...caseBlocks.flat(),
			'}',
			'',
		].join('\n');
	}
	/**
	 * Writes the block of one case.
	 *
	 * @param fn    - The asked function.
	 * @param args  - The arguments as literals.
	 * @param index - Position of the case, from 0.
	 * @returns The block that runs the case under `catch_unwind`, prints its line and flushes.
	 *
	 * @example
	 * this.caseBlock('two_sum', 'vec![2, 7], 9', 0);
	 */
	private caseBlock(fn: string, args: string, index: number): string[] {
		return [
			'\t{',
			'\t\tlet __t0 = Instant::now();',
			`\t\tlet __r = panic::catch_unwind(AssertUnwindSafe(|| solution::${fn}(${args})));`,
			'\t\tlet __ms = __t0.elapsed().as_millis();',
			'\t\tmatch __r {',
			'\t\t\tOk(__v) => {',
			`\t\t\t\tprintln!("${LEET_SENTINEL}{{\\"index\\":${index},\\"actual\\":{},\\"ms\\":{}}}", __quote(&__v.leet_json()), __ms);`,
			'\t\t\t}',
			'\t\t\tErr(__e) => {',
			`\t\t\t\tprintln!("${LEET_SENTINEL}{{\\"index\\":${index},\\"error\\":{},\\"ms\\":{}}}", __quote(&__panic_msg(__e)), __ms);`,
			'\t\t\t}',
			'\t\t}',
			'\t\tio::stdout().flush().unwrap();',
			'\t}',
		];
	}
	/**
	 * The escapes of `JSON.stringify`, `\u00XX` for the other control characters included: the expected
	 * side is written with it, and one difference is a silent wrong grade.
	 *
	 * @returns The lines of `__quote`.
	 *
	 * @example
	 * this.quoteHelper();
	 */
	private quoteHelper(): string[] {
		return [
			'fn __quote(s: &str) -> String {',
			'\tlet mut out = String::from("\\"");',
			'\tfor c in s.chars() {',
			'\t\tmatch c {',
			String.raw`			'\\' => out.push_str("\\\\"),`,
			String.raw`			'"' => out.push_str("\\\""),`,
			String.raw`			'\n' => out.push_str("\\n"),`,
			String.raw`			'\r' => out.push_str("\\r"),`,
			String.raw`			'\t' => out.push_str("\\t"),`,
			String.raw`			'\u{8}' => out.push_str("\\b"),`,
			String.raw`			'\u{c}' => out.push_str("\\f"),`,
			'\t\t\t_ if (c as u32) < 0x20 => out.push_str(&format!("\\\\u{:04x}", c as u32)),',
			'\t\t\t_ => out.push(c),',
			'\t\t}',
			'\t}',
			'\tout.push(\'"\');',
			'\tout',
			'}',
		];
	}
	/**
	 * Compact JSON with sorted keys for every type `RustSyntax` names, and `Option`. A whole `f64` has no
	 * decimal point, so that `3.0` equals an expected `3`.
	 *
	 * @returns The lines of the trait and its implementations.
	 *
	 * @example
	 * this.leetJsonHelper();
	 */
	private leetJsonHelper(): string[] {
		return [
			'trait LeetJson { fn leet_json(&self) -> String; }',
			'',
			'impl LeetJson for i32 { fn leet_json(&self) -> String { self.to_string() } }',
			'impl LeetJson for bool { fn leet_json(&self) -> String { self.to_string() } }',
			'impl LeetJson for String { fn leet_json(&self) -> String { __quote(self) } }',
			'impl LeetJson for &str { fn leet_json(&self) -> String { __quote(self) } }',
			'impl LeetJson for f64 {',
			'\tfn leet_json(&self) -> String {',
			'\t\tif self.is_finite() && *self == self.trunc() { return (*self as i64).to_string(); }',
			'\t\tself.to_string()',
			'\t}',
			'}',
			'impl<T: LeetJson> LeetJson for Vec<T> {',
			'\tfn leet_json(&self) -> String {',
			'\t\tformat!("[{}]", self.iter().map(|x| x.leet_json()).collect::<Vec<_>>().join(","))',
			'\t}',
			'}',
			'impl<T: LeetJson> LeetJson for Option<T> {',
			'\tfn leet_json(&self) -> String {',
			'\t\tmatch self { Some(v) => v.leet_json(), None => String::from("null") }',
			'\t}',
			'}',
			'impl<V: LeetJson> LeetJson for HashMap<String, V> {',
			'\tfn leet_json(&self) -> String {',
			'\t\tlet mut __keys: Vec<&String> = self.keys().collect();',
			'\t\t__keys.sort();',
			'\t\tlet __body = __keys.iter()',
			'\t\t\t.map(|k| format!("{}:{}", __quote(k), self[*k].leet_json()))',
			'\t\t\t.collect::<Vec<_>>().join(",");',
			'\t\tformat!("{{{}}}", __body)',
			'\t}',
			'}',
		];
	}
	/**
	 * Writes the reading of a panic payload.
	 *
	 * @returns The lines of `__panic_msg`, the text of a `panic!`.
	 *
	 * @example
	 * this.panicMessageHelper();
	 */
	private panicMessageHelper(): string[] {
		return [
			'fn __panic_msg(e: Box<dyn std::any::Any + Send>) -> String {',
			'\tif let Some(s) = e.downcast_ref::<&str>() { return s.to_string(); }',
			'\tif let Some(s) = e.downcast_ref::<String>() { return s.clone(); }',
			'\tString::from("panic")',
			'}',
		];
	}
}
