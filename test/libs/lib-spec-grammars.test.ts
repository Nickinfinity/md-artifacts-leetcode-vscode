import * as assert from 'node:assert';
import type { LibEcosystem } from '../../src/types/languages.js';
import { GrammarExpectations } from '../support/grammar-expectations.js';
import { LibraryRig } from '../support/library-rig.js';

/**
 * Unit tests for the four bounded spec grammars — the trust boundary between
 * untrusted `.md` frontmatter and four package managers.
 *
 * Each grammar is a **subset** of what its CLI accepts, parsed into fields
 * rather than waved through by one mega-regex: every field pattern is
 * anchored, starts with an alphanumeric class (so a leading `-` or `.` cannot
 * match), and contains no nested quantifier (`S8786`).
 *
 * No form that fetches from an author-chosen location is admitted in any
 * ecosystem — a `git+`, `path =`, direct-reference or repository-override spec
 * makes the allowlist decorative, because the allowlist can bound the shape of
 * a *name* and nothing about a URL.
 */
suite('lib-spec grammars', () => {

	const registry = new LibraryRig().ecosystems;

	/** Parses with the grammar of one registry. */
	function parseSpec(ecosystem: LibEcosystem, raw: string) {
		const found = registry.get(ecosystem);
		assert.ok(found, ecosystem);
		return found.grammar.parse(raw);
	}

	/** Assert a refusal and hand back its reason, so a test can pin the wording. */
	function refusalOf(ecosystem: LibEcosystem, raw: string): string {
		const found = registry.get(ecosystem);
		assert.ok(found, ecosystem);
		return new GrammarExpectations(found.grammar).refusal(raw);
	}

	suite('shared refusals — every ecosystem', () => {

		const ecosystems: LibEcosystem[] = ['pnpm', 'pip', 'cargo', 'maven'];

		/** The one guard a leading-character anchor cannot express. */
		test('refuses `..` anywhere', () => {
			for (const ecosystem of ecosystems) {
				refusalOf(ecosystem, 'a/..');
				refusalOf(ecosystem, '../../etc/passwd');
				refusalOf(ecosystem, 'a/../../etc');
				refusalOf(ecosystem, 'a:b:..');
			}
		});

		test('refuses an absolute path', () => {
			for (const ecosystem of ecosystems) { refusalOf(ecosystem, '/etc/passwd'); }
		});

		test('refuses flag-shaped specs', () => {
			for (const ecosystem of ecosystems) {
				refusalOf(ecosystem, '--target=/etc');
				refusalOf(ecosystem, '-rf');
			}
		});

		test('refuses shell metacharacters and whitespace', () => {
			for (const ecosystem of ecosystems) {
				refusalOf(ecosystem, 'requests; rm -rf /');
				refusalOf(ecosystem, '`whoami`');
				refusalOf(ecosystem, 'lodash\n--evil');
				refusalOf(ecosystem, 'a b');
			}
		});

		test('refuses an empty spec', () => {
			for (const ecosystem of ecosystems) {
				refusalOf(ecosystem, '');
				refusalOf(ecosystem, '   ');
			}
		});

		test('refuses a NUL-byte payload', () => {
			for (const ecosystem of ecosystems) {
				refusalOf(ecosystem, 'pkg\u0000');
				refusalOf(ecosystem, 'pkg%00');
			}
		});

		/**
		 * The `S8786` line: a pathological input must **return**, not hang. A
		 * nested quantifier anywhere in these patterns turns this into a
		 * multi-second backtrack.
		 */
		test('returns promptly on a 10 000-character spec', () => {
			const long = 'a'.repeat(10_000);
			const started = Date.now();
			for (const ecosystem of ecosystems) {
				parseSpec(ecosystem, long);
				parseSpec(ecosystem, `${long}@${long}`);
				parseSpec(ecosystem, `${long}!`);
			}
			assert.ok(Date.now() - started < 1_000, 'spec parsing must be linear');
		});

		test('the reason names the offending spec', () => {
			assert.match(refusalOf('pip', '-r requirements.txt'), /-r requirements\.txt/);
			assert.match(refusalOf('maven', 'guava'), /guava/);
		});
	});
});
