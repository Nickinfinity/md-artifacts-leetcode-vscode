import * as assert from 'node:assert';
import { ExtensionRig } from '../support/extension-rig.js';
import { Golden } from '../support/golden.js';

// The nonce stands twice in the page, in the policy and on the script, and differs on each render.
const golden = new Golden('settings', html => {
	const nonce = /'nonce-([^']+)'/.exec(html)?.[1];
	return nonce ? html.replaceAll(nonce, 'NONCE') : html;
});

suite('settings page golden', () => {
	let rig: ExtensionRig;

	setup(async () => { rig = await ExtensionRig.start(); });
	teardown(() => rig.stop());

	test('golden: settings page', async () => {
		const before = rig.panels.length;
		await rig.run('md-leetcode.settings');
		assert.strictEqual(rig.panels.length, before + 1);
		golden.matches('page.html', rig.panels[before].html);
	});
});
