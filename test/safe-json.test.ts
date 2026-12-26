import * as assert from 'node:assert';
import { SafeJson } from '../src/shared/safe-json.js';

/**
 * Unit tests for the shared guarded-JSON-parse used at every untrusted decode
 * boundary (test fences, meta/attempt comments, sentinel result lines).
 */
suite('SafeJson', () => {
    const json = new SafeJson();

    test('parses valid JSON', () => {
        assert.deepStrictEqual(json.parse('{"index":0,"ms":2}'), { index: 0, ms: 2 });
        assert.deepStrictEqual(json.parse('[1,2,3]'), [1, 2, 3]);
    });

    test('returns null for malformed JSON instead of throwing', () => {
        assert.strictEqual(json.parse('{ truncated'), null);
        assert.strictEqual(json.parse('not json'), null);
        assert.strictEqual(json.parse(''), null);
    });

    test('preserves JSON primitives and null', () => {
        assert.strictEqual(json.parse('42'), 42);
        assert.strictEqual(json.parse('"hi"'), 'hi');
        assert.strictEqual(json.parse('null'), null);
    });
});
