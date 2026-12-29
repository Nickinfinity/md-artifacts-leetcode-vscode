import * as assert from 'node:assert';
import type { LibSpecGrammar, ParsedLibSpec } from '../../src/libs/lib-spec-grammar.js';

/**
 * Asks a grammar and fails the test when it answers the other way.
 *
 * Pattern: Adapter
 *
 * @example
 * new GrammarExpectations(new CargoGrammar()).spec('rand');
 */
export class GrammarExpectations<S extends ParsedLibSpec> {
	/** @param grammar - The grammar under test. */
	constructor(private readonly grammar: LibSpecGrammar<S>) {}

	/** @returns The reason of the refusal, so a test can pin the wording. */
	refusal(raw: string): string {
		const parsed = this.grammar.parse(raw);
		assert.strictEqual(parsed.ok, false, `expected '${raw}' to be refused`);
		return parsed.ok ? '' : parsed.reason;
	}

	/** @returns The parsed fields. */
	spec(raw: string): S {
		const parsed = this.grammar.parse(raw);
		assert.ok(parsed.ok, `expected '${raw}' to parse`);
		return parsed.spec;
	}

	/** @returns The fields of each text, so no test can hand an installer an unparsed spec. */
	specs(raws: readonly string[]): S[] {
		return raws.map(raw => this.spec(raw));
	}
}
