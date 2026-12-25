import * as fs from 'node:fs';
import * as path from 'node:path';
import { Golden } from './support/golden.js';

suite('manifest golden', () => {
	test('golden: manifest', () => {
		const manifest: Record<string, unknown> = JSON.parse(
			fs.readFileSync(path.join(Golden.repositoryRoot(), 'package.json'), 'utf8'),
		);
		const { contributes, activationEvents, main, engines } = manifest;
		new Golden('interactions').matches(
			'manifest.json', `${JSON.stringify({ contributes, activationEvents, main, engines }, null, '\t')}\n`,
		);
	});
});
