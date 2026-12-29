import { BoundedGrammar } from '../bounded-grammar.js';
import type { LibSpecParse, ParsedLibSpec } from '../lib-spec-grammar.js';

const CARGO_NAME_RE = /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/;
const CARGO_REQ_RE = /^[\^~<>=]{0,2}[0-9][0-9A-Za-z.*-]*$/;
const CARGO_FEATURE_RE = /^[a-z0-9][a-z0-9_-]*$/;

/**
 * A cargo dependency: a crate, a version requirement and features.
 *
 * Pattern: DTO
 *
 * @example
 * const serde: CargoLibSpec = { ecosystem: 'cargo', name: 'serde', req: '^1', features: ['derive'] };
 */
export interface CargoLibSpec extends ParsedLibSpec {
	readonly ecosystem: 'cargo';
	readonly name: string;
	/** As written; without it, the latest. */
	readonly req?: string;
	/** Of `crate@1+derive+std`. */
	readonly features: readonly string[];
}

/**
 * The crates that cargo may install. No inline TOML passes, so `git =`, `path =`, `registry =` and
 * `default-features = false` are refused by the patterns and not by a list of spellings. Build
 * metadata (`1.0.0+build`) is not supported: `+` separates features.
 *
 * Pattern: Specification (concrete), Template Method (concrete)
 *
 * @example
 * new CargoGrammar().parse('serde@^1+derive+std');
 */
export class CargoGrammar extends BoundedGrammar<CargoLibSpec> {
	/** @inheritdoc */
	protected fields(raw: string): LibSpecParse<CargoLibSpec> {
		const at = raw.indexOf('@');
		const name = at === -1 ? raw : raw.slice(0, at);
		if (!CARGO_NAME_RE.test(name)) { return this.refuse(raw, 'is not a plain crate name'); }
		if (at === -1) { return { ok: true, spec: { ecosystem: 'cargo', name, features: [] } }; }

		const [req, ...features] = raw.slice(at + 1).split('+');
		if (!CARGO_REQ_RE.test(req)) { return this.refuse(raw, 'does not carry a plain version requirement'); }
		if (features.some(feature => !CARGO_FEATURE_RE.test(feature))) {
			return this.refuse(raw, 'declares a feature that is not a plain identifier');
		}

		return { ok: true, spec: { ecosystem: 'cargo', name, req, features } };
	}
}
