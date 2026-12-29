import * as assert from 'node:assert';
import { PnpmGrammar } from '../../src/libs/pnpm/pnpm-grammar.js';
import { GrammarExpectations } from '../support/grammar-expectations.js';

/**
 * The names that pnpm may install. Its installer is driven through the cache, in
 * `test/pnpm-installer.test.ts`.
 */
suite('pnpm ecosystem', () => {

	const grammar = new GrammarExpectations(new PnpmGrammar());

	suite('grammar', () => {

		test('parses a bare name', () => {
			assert.deepStrictEqual(grammar.spec('react'), { ecosystem: 'pnpm', name: 'react' });
		});

		test('parses a name with a range', () => {
			assert.deepStrictEqual(
				grammar.spec('react@^19.0.0'),
				{ ecosystem: 'pnpm', name: 'react', range: '^19.0.0' },
			);
		});

		test('keeps the scope as part of the name', () => {
			assert.deepStrictEqual(
				grammar.spec('@types/node@^20'),
				{ ecosystem: 'pnpm', name: '@types/node', range: '^20' },
			);
			assert.deepStrictEqual(
				grammar.spec('@types/node'),
				{ ecosystem: 'pnpm', name: '@types/node' },
			);
		});

		/**
		 * pnpm accepts all four of these and each one fetches or links from a
		 * location the artifact chose, which is precisely what the allowlist
		 * cannot bound.
		 */
		test('refuses every fetch-from-anywhere protocol', () => {
			for (const hostile of [
				'file:../../etc', 'link:/', 'git+ssh://x/y', 'workspace:*',
				'https://evil.example/x.tgz',
			]) {
				grammar.refusal(hostile);
			}
		});
	});
});
