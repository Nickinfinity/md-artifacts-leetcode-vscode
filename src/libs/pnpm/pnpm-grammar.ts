import { BoundedGrammar } from '../bounded-grammar.js';
import type { LibSpecParse, ParsedLibSpec } from '../lib-spec-grammar.js';

const NPM_NAME_RE = /^@?[a-zA-Z0-9][a-zA-Z0-9._/-]*$/;
const NPM_RANGE_RE = /^[a-zA-Z0-9.^~*+-]+$/;

/**
 * A package of the npm registry: a scoped or unscoped name with an optional range.
 *
 * Pattern: DTO
 *
 * @example
 * const types: PnpmLibSpec = { ecosystem: 'pnpm', name: '@types/node', range: '^20' };
 */
export interface PnpmLibSpec extends ParsedLibSpec {
	readonly ecosystem: 'pnpm';
	/** The name **with** any `@scope/`: npm, `node_modules` and the warm probe all use it so. */
	readonly name: string;
	/** The version range as written; without it, the latest. */
	readonly range?: string;
}

/**
 * The names that pnpm may install. No `file:`, `link:`, `git+`, `workspace:` or URL: each fetches
 * from a place that the note chose, which a shape of a name cannot bound.
 *
 * Pattern: Specification (concrete), Template Method (concrete)
 *
 * @example
 * new PnpmGrammar().parse('react@^19.0.0');
 */
export class PnpmGrammar extends BoundedGrammar<PnpmLibSpec> {
	/** @inheritdoc */
	protected fields(raw: string): LibSpecParse<PnpmLibSpec> {
		// Only the last `@` can open a range: the other one a name admits is the scope mark at 0.
		const at = raw.lastIndexOf('@');
		const name = at > 0 ? raw.slice(0, at) : raw;
		const range = at > 0 ? raw.slice(at + 1) : undefined;

		if (!NPM_NAME_RE.test(name)) { return this.refuse(raw, 'is not a plain package name'); }
		if (range !== undefined && !NPM_RANGE_RE.test(range)) {
			return this.refuse(raw, 'does not carry a plain version range');
		}
		return { ok: true, spec: range === undefined
			? { ecosystem: 'pnpm', name }
			: { ecosystem: 'pnpm', name, range } };
	}
}
