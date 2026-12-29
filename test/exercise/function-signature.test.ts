import * as assert from 'node:assert';
import { FunctionSignature } from '../../src/exercise/function-signature.js';
import { ExerciseBuilder } from '../support/exercise-builder.js';

suite('FunctionSignature', () => {
	const builder = new ExerciseBuilder({ functionName: 'ABCheck', params: [], returns: 'bool' });

	test('returns the override for a listed language', () => {
		const parsed = builder.with({ functions: { python: 'ab_check' } }).build();
		assert.strictEqual(new FunctionSignature(parsed, 'python').name, 'ab_check');
	});

	test('falls back to functionName for an unlisted language', () => {
		const parsed = builder.with({ functions: { python: 'ab_check' } }).build();
		assert.strictEqual(new FunctionSignature(parsed, 'java').name, 'ABCheck');
	});

	test('falls back to functionName when no functions map is declared', () => {
		assert.strictEqual(new FunctionSignature(builder.build(), 'python').name, 'ABCheck');
	});

	test('carries the parameters, their names and the result', () => {
		const signature = new FunctionSignature(new ExerciseBuilder().build(), 'java');
		assert.deepStrictEqual(signature.params.map(param => param.type), ['int[]', 'int']);
		assert.strictEqual(signature.names, 'nums, target');
		assert.strictEqual(signature.returns, 'int[]');
	});
});
