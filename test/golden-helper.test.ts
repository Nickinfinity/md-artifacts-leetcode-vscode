import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { ExerciseBuilder } from './support/exercise-builder.js';
import { Golden } from './support/golden.js';

suite('Golden', () => {
	const folder = `helper-${process.pid}`;
	const root = path.join(Golden.repositoryRoot(), 'test', 'snapshots', folder);
	const before = process.env.UPDATE_GOLDEN;

	setup(() => { delete process.env.UPDATE_GOLDEN; });
	teardown(() => {
		if (before === undefined) { delete process.env.UPDATE_GOLDEN; } else { process.env.UPDATE_GOLDEN = before; }
		fs.rmSync(root, { recursive: true, force: true });
	});

	test('a missing golden fails and names its path', () => {
		assert.throws(() => new Golden(folder).matches('none.txt', 'x'), new RegExp(`${folder}.none\\.txt`));
		assert.strictEqual(fs.existsSync(root), false);
	});

	test('UPDATE_GOLDEN=1 writes, and the next run compares', () => {
		process.env.UPDATE_GOLDEN = '1';
		new Golden(folder).matches('a.txt', 'one\n');
		delete process.env.UPDATE_GOLDEN;
		new Golden(folder).matches('a.txt', 'one\n');
	});

	test('one changed character fails', () => {
		process.env.UPDATE_GOLDEN = '1';
		new Golden(folder).matches('a.txt', 'one');
		delete process.env.UPDATE_GOLDEN;
		assert.throws(() => new Golden(folder).matches('a.txt', 'One'), /a\.txt differs/);
	});

	test('a name outside the folder is refused', () => {
		process.env.UPDATE_GOLDEN = '1';
		assert.throws(() => new Golden(folder).matches('../outside.txt', 'x'), /lies outside/);
		assert.strictEqual(fs.existsSync(path.join(path.dirname(root), 'outside.txt')), false);
	});

	test('the normaliser applies before comparing and before writing', () => {
		const golden = new Golden(folder, text => text.replace(/\d+/g, 'N'));
		process.env.UPDATE_GOLDEN = '1';
		golden.matches('a.txt', 'run 1');
		assert.strictEqual(fs.readFileSync(path.join(root, 'a.txt'), 'utf8'), 'run N');
		delete process.env.UPDATE_GOLDEN;
		golden.matches('a.txt', 'run 22');
	});

	test('the root is found from dist/ and from dist/<task>/', () => {
		const manifest: unknown = JSON.parse(fs.readFileSync(path.join(Golden.repositoryRoot(), 'package.json'), 'utf8'));
		assert.ok(typeof manifest === 'object' && manifest !== null && 'name' in manifest);
		assert.strictEqual(manifest.name, 'md-artifacts-leetcode-vscode');
		assert.ok(__dirname.startsWith(path.join(Golden.repositoryRoot(), 'dist') + path.sep));
	});
});

suite('ExerciseBuilder', () => {
	test('a builder never shares an array between two exercises', () => {
		const builder = new ExerciseBuilder({ tags: ['array'] });
		const first = builder.build();
		first.tags.push('changed');
		first.params.pop();
		assert.deepStrictEqual(builder.build().tags, ['array']);
		assert.strictEqual(new ExerciseBuilder().build().params.length, 2);
		assert.strictEqual(builder.with({ title: 'Other' }).build().title, 'Other');
		assert.strictEqual(builder.build().title, 'Two Sum');
	});
});
