import * as assert from 'node:assert';
import { CanonicalJson } from '../src/shared/canonical-json.js';

/**
 * Unit tests for the canonical serialiser both sides of a test comparison run
 * through. Its whole job is to make `[0,1]` from three different languages
 * compare equal, and `{a:1,b:2}` equal `{b:2,a:1}`.
 */
suite('CanonicalJson', () => {
    const json = new CanonicalJson();

    test('sorts object keys', () => {
        assert.strictEqual(json.write({ b: 1, a: 2 }), '{"a":2,"b":1}');
    });

    test('sorts keys recursively', () => {
        assert.strictEqual(json.write({ z: { d: 1, c: 2 } }), '{"z":{"c":2,"d":1}}');
    });

    test('emits no whitespace', () => {
        assert.strictEqual(json.write([1, 2, 3]), '[1,2,3]');
        assert.ok(!json.write({ a: [1, 2] }).includes(' '));
    });

    test('two objects differing only in key order serialise identically', () => {
        assert.strictEqual(json.write({ a: 1, b: 2 }), json.write({ b: 2, a: 1 }));
    });

    test('nested arrays keep their order', () => {
        assert.strictEqual(json.write([[1, 2], [3]]), '[[1,2],[3]]');
    });

    test('null and undefined both serialise to null', () => {
        assert.strictEqual(json.write(null), 'null');
        assert.strictEqual(json.write(undefined), 'null');
    });

    test('array holes and nested undefined become null', () => {
        assert.strictEqual(json.write([1, undefined, 3]), '[1,null,3]');
    });

    test('numbers are not reformatted', () => {
        assert.strictEqual(json.write(0), '0');
        assert.strictEqual(json.write(-1.5), '-1.5');
        assert.strictEqual(json.write(1), '1');
    });

    test('booleans serialise unquoted', () => {
        assert.strictEqual(json.write(true), 'true');
        assert.strictEqual(json.write(false), 'false');
    });

    test('strings are escaped as JSON strings', () => {
        assert.strictEqual(json.write('hi'), '"hi"');
        assert.strictEqual(json.write('a"b'), '"a\\"b"');
        assert.strictEqual(json.write('a\nb'), '"a\\nb"');
    });

    test('empty containers', () => {
        assert.strictEqual(json.write([]), '[]');
        assert.strictEqual(json.write({}), '{}');
    });

    test('matches the shape Java and Python envs emit for a pair of indices', () => {
        assert.strictEqual(json.write([0, 1]), '[0,1]');
    });
});
