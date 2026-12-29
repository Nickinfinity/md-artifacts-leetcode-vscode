import * as assert from 'node:assert';
import * as fs from 'node:fs';
import type { LibEcosystem } from '../../src/types/languages.js';
import { NodeProcessRunner } from '../../src/process/node-process-runner.js';
import { LibraryRig } from '../support/library-rig.js';

/**
 * One small real install per registry. Opt-in, because it needs the four tools and a network:
 *
 * ```bash
 * LEET_LIBS_E2E=1 MD_LEETCODE_LIBCACHE="$(mktemp -d)" node_modules/.bin/mocha --ui tdd dist/test/libs/install-e2e.test.js
 * ```
 *
 * It refuses to run without `MD_LEETCODE_LIBCACHE`, so it never writes into the cache of the user.
 */
suite('library installs, end to end', () => {

	const SMALLEST: Readonly<Record<LibEcosystem, string>> = {
		pnpm: 'is-number@7.0.0',
		pip: 'six==1.17.0',
		cargo: 'itoa@1',
		maven: 'org.slf4j:slf4j-api:2.0.16',
	};

	for (const [ecosystem, spec] of Object.entries(SMALLEST) as [LibEcosystem, string][]) {
		test(`${ecosystem} installs ${spec}, then reads warm`, async function () {
			if (!process.env.LEET_LIBS_E2E) { this.skip(); }
			assert.ok(process.env.MD_LEETCODE_LIBCACHE, 'set MD_LEETCODE_LIBCACHE to a temporary folder');
			this.timeout(600_000);
			const { cache } = new LibraryRig(new NodeProcessRunner());

			const first = await cache.resolve(ecosystem, [spec]);
			assert.ok(first.ok, first.ok ? '' : first.reason);
			const marked = fs.statSync(`${first.dir}/.leet-installed`).mtimeMs;

			assert.deepStrictEqual(await cache.resolve(ecosystem, [spec]), first);
			assert.strictEqual(fs.statSync(`${first.dir}/.leet-installed`).mtimeMs, marked, 'installed a second time');
		});
	}
});
