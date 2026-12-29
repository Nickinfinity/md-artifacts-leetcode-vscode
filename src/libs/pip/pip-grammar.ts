import { BoundedGrammar } from '../bounded-grammar.js';
import type { LibSpecParse, ParsedLibSpec } from '../lib-spec-grammar.js';

const PIP_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const PIP_EXTRA_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const PIP_PRED_RE = /^(==|>=|<=|~=|!=|<|>)[0-9][A-Za-z0-9.*!-]*$/;

/**
 * A pip requirement: a name, extras and version predicates.
 *
 * Pattern: DTO
 *
 * @example
 * const numpy: PipLibSpec = { ecosystem: 'pip', name: 'numpy', extras: [], predicates: ['>=2', '<3'] };
 */
export interface PipLibSpec extends ParsedLibSpec {
	readonly ecosystem: 'pip';
	readonly name: string;
	/** Of `name[a,b]`, without the brackets. */
	readonly extras: readonly string[];
	/** Each with its operator, as in `>=2`. */
	readonly predicates: readonly string[];
}

/**
 * The requirements that pip may install: a subset of PEP 508. No environment marker, no
 * `name @ url`, no VCS URL, no `-r file`: each reads or fetches from a place that the note chose.
 *
 * Pattern: Specification (concrete), Template Method (concrete)
 *
 * @example
 * new PipGrammar().parse('requests[socks]==2.32.3');
 */
export class PipGrammar extends BoundedGrammar<PipLibSpec> {
	/** @inheritdoc */
	protected fields(raw: string): LibSpecParse<PipLibSpec> {
		const split = this.splitExtras(raw);
		if (!split) { return this.refuse(raw, 'has an unterminated extras list'); }

		const cut = this.predicateStart(split.head);
		const name = cut === -1 ? split.head : split.head.slice(0, cut);
		if (!PIP_NAME_RE.test(name)) { return this.refuse(raw, 'is not a plain requirement name'); }

		const extras = split.extras === '' ? [] : split.extras.split(',');
		if (extras.some(extra => !PIP_EXTRA_RE.test(extra))) {
			return this.refuse(raw, 'declares an extra that is not a plain identifier');
		}

		// Predicates stand before the extras (`numpy>=2`) or after them
		// (`requests[socks]==2.32.3`), never both, so one side is always empty.
		const predicateText = (cut === -1 ? '' : split.head.slice(cut)) + split.rest;
		const predicates = predicateText === '' ? [] : predicateText.split(',');
		if (predicates.some(predicate => !PIP_PRED_RE.test(predicate))) {
			return this.refuse(raw, 'declares a version predicate this grammar does not admit');
		}

		return { ok: true, spec: { ecosystem: 'pip', name, extras, predicates } };
	}

	/**
	 * Splits `name[a,b]rest` without a nested quantifier.
	 *
	 * @param raw - One requirement.
	 * @returns The three parts, or `null` for a `[` that never closes.
	 * @example
	 * this.splitExtras('x[a]==1'); // { head: 'x', extras: 'a', rest: '==1' }
	 */
	private splitExtras(raw: string): { head: string; extras: string; rest: string } | null {
		const open = raw.indexOf('[');
		if (open === -1) { return { head: raw, extras: '', rest: '' }; }

		const close = raw.indexOf(']', open);
		if (close === -1) { return null; }
		return { head: raw.slice(0, open), extras: raw.slice(open + 1, close), rest: raw.slice(close + 1) };
	}

	/**
	 * Finds where the version predicates begin.
	 * @param text - A name with or without predicates.
	 * @returns Where the first operator starts, or `-1`.
	 * @example
	 * this.predicateStart('numpy>=2'); // 5
	 */
	private predicateStart(text: string): number {
		for (let i = 0; i < text.length; i++) {
			if ('<>=!~'.includes(text[i])) { return i; }
		}
		return -1;
	}
}
