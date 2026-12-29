import type { LiteralPattern } from '../../shared/literal-pattern.js';

/**
 * The loops found in a source.
 *
 * Pattern: DTO
 *
 * @example
 * const found: LoopScan = { maxDepth: 2, hasEarlyReturn: false };
 */
export interface LoopScan { readonly maxDepth: number; readonly hasEarlyReturn: boolean }
/**
 * Everything a scan found.
 *
 * Pattern: DTO
 *
 * @example
 * const found: SourceFacts = { maxDepth: 1, hasEarlyReturn: false, sorts: true, unknownCost: false, recursive: false, memoized: false };
 */
export interface SourceFacts extends LoopScan {
	readonly sorts: boolean; readonly unknownCost: boolean; readonly recursive: boolean; readonly memoized: boolean;
}
/**
 * The library calls of one language that sort, or whose cost a loop count misses.
 *
 * Pattern: DTO
 *
 * @example
 * const found: KnownCalls = { sorts: [/\bsorted\s*\(/], unknownCost: [] };
 */
export interface KnownCalls { readonly sorts: readonly RegExp[]; readonly unknownCost: readonly RegExp[] }

/**
 * Loose sign that a recursion keeps a memo.
 */
const MEMO_RE = /\b(memo|cache|dp)\b/i;

/**
 * Reads the facts of a source for the estimate: it takes comments and strings out, then looks for
 * loops, known calls, a self call and a memo. A language family fills in the first two steps.
 *
 * Pattern: Template Method
 *
 * @example
 * new PythonScanner('python', calls, new LiteralPattern()).scan(code, 'fib').recursive;
 */
export abstract class SourceScanner {
	/**
	 * Takes what differs between the languages.
	 *
	 * @param language - Canonical `languageId` this scanner reads.
	 * @param calls    - Its known library calls.
	 * @param pattern  - Escapes the function name.
	 *
	 * @example
	 * new BraceScanner('java', KNOWN_CALLS.java, new LiteralPattern());
	 */
	constructor(readonly language: string, private readonly calls: KnownCalls, private readonly pattern: LiteralPattern) {}
	/**
	 * Reads the facts of one candidate.
	 *
	 * @param code         - The candidate.
	 * @param functionName - Its function, for the self call; without one no recursion is looked for.
	 * @returns The facts of the source.
	 *
	 * @example
	 * scanner.scan('for x in xs:\n\tpass').maxDepth; // → 1
	 */
	scan(code: string, functionName?: string): SourceFacts {
		const source = this.strip(code);
		return {
			...this.loops(source),
			sorts: this.calls.sorts.some(call => call.test(source)),
			unknownCost: this.calls.unknownCost.some(call => call.test(source)),
			recursive: this.recursive(source, functionName),
			memoized: MEMO_RE.test(source),
		};
	}
	/**
	 * Takes comments and strings out.
	 *
	 * @param code - The candidate.
	 * @returns The source with comments and string bodies blanked, line breaks kept.
	 *
	 * @example
	 * this.strip('x = 1  # for');
	 */
	protected abstract strip(code: string): string;
	/**
	 * Measures the loop nesting.
	 *
	 * @param source - A stripped source.
	 * @returns Deepest loop nesting, and whether a `return` or `break` sits in a loop.
	 *
	 * @example
	 * this.loops('for (;;) { for (;;) {} }'); // → { maxDepth: 2, hasEarlyReturn: false }
	 */
	protected abstract loops(source: string): LoopScan;
	/**
	 * Blanks a comment up to the end of its line.
	 *
	 * @param code  - The source.
	 * @param start - Where the comment opens.
	 * @param out   - Receives one space per character.
	 * @returns Where the line ends.
	 *
	 * @example
	 * this.consumeLineComment('# a', 0, out); // → 3
	 */
	protected consumeLineComment(code: string, start: number, out: string[]): number {
		let i = start;
		while (i < code.length && code[i] !== '\n') { out.push(' '); i++; }
		return i;
	}
	/**
	 * A function that names itself twice has declared and called itself.
	 *
	 * @param source - A stripped source.
	 * @param name   - The function.
	 * @returns Whether it calls itself.
	 *
	 * @example
	 * this.recursive('function fib(n){ return fib(n-1); }', 'fib'); // → true
	 */
	private recursive(source: string, name?: string): boolean {
		if (!name) { return false; }
		return [...source.matchAll(new RegExp(String.raw`\b${this.pattern.escape(name)}\s*\(`, 'g'))].length >= 2;
	}
}
