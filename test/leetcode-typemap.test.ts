import * as assert from 'node:assert';
import { JavaSyntax } from '../src/languages/java/java-syntax.js';
import { RustSyntax } from '../src/languages/rust/rust-syntax.js';
import { TypeScriptSyntax } from '../src/languages/typescript/typescript-syntax.js';
import { languages } from '../src/services/languages.js';
import { BuiltLanguages } from './support/built-languages.js';

const java = new JavaSyntax();
const rust = new RustSyntax();
const typescript = new TypeScriptSyntax();
const literals = new BuiltLanguages().literals('rust');

/**
 * Unit tests for the type names of Java, Rust and TypeScript.
 *
 * Covers primitives, single + nested arrays, generic maps, and passthrough
 * fallbacks for unknown generics.
 */
suite('TypeSyntax', () => {

    test('a type named like a member of every object is not boxed (java)', () => {
        assert.strictEqual(java.write('map<constructor,__proto__>'), 'Map<constructor, __proto__>');
    });

    // ── Primitives ────────────────────────────────────────────────────────────

    test('int → int (java)',          () => assert.strictEqual(java.write('int'),       'int'));
    test('int → number (typescript)', () => assert.strictEqual(typescript.write('int'), 'number'));
    test('int → i32 (rust)',          () => assert.strictEqual(rust.write('int'),       'i32'));

    test('float → double (java)',     () => assert.strictEqual(java.write('float'),       'double'));
    test('float → f64 (rust)',        () => assert.strictEqual(rust.write('float'),       'f64'));

    test('string → String (java)',    () => assert.strictEqual(java.write('string'),       'String'));
    test('string → string (typescript)', () => assert.strictEqual(typescript.write('string'), 'string'));
    test('string → String (rust)',    () => assert.strictEqual(rust.write('string'),       'String'));

    test('bool → boolean (java)',     () => assert.strictEqual(java.write('bool'),       'boolean'));
    test('bool → bool (rust)',        () => assert.strictEqual(rust.write('bool'),       'bool'));

    // ── Arrays ────────────────────────────────────────────────────────────────

    test('int[] → int[] (java)',           () => assert.strictEqual(java.write('int[]'),       'int[]'));
    test('int[] → number[] (typescript)',  () => assert.strictEqual(typescript.write('int[]'), 'number[]'));
    test('int[] → Vec<i32> (rust)',        () => assert.strictEqual(rust.write('int[]'),       'Vec<i32>'));


    test('int[][] → int[][] (java)',                 () => assert.strictEqual(java.write('int[][]'),   'int[][]'));
    test('int[][] → Vec<Vec<i32>> (rust)',           () => assert.strictEqual(rust.write('int[][]'),   'Vec<Vec<i32>>'));

    // ── Maps ──────────────────────────────────────────────────────────────────

    test('map<string,int> → Map<String, Integer> (java)',     () =>
        assert.strictEqual(java.write('map<string,int>'),       'Map<String, Integer>'));
    test('map<string,int> → Record<string, number> (typescript)', () =>
        assert.strictEqual(typescript.write('map<string,int>'), 'Record<string, number>'));
    test('map<string,int> → HashMap<String, i32> (rust)',     () =>
        assert.strictEqual(rust.write('map<string,int>'),       'HashMap<String, i32>'));

    // ── Edge cases ────────────────────────────────────────────────────────────

    test('unknown generic type returns passthrough', () => {
        assert.strictEqual(java.write('CustomType'), 'CustomType');
    });

    test('an unknown language has no support', () => {
        assert.strictEqual(languages.find('ruby'), undefined);
    });

});

/**
 * Unit tests for the Rust literal writer.
 *
 * Java, Python and JavaScript coverage lives in test/leetcode-codegen.test.ts;
 * this suite is the failing-test-first net for T2 (Rust literal support).
 */
suite('RustLiterals', () => {

    test('number and boolean unchanged (rust)', () => {
        assert.strictEqual(literals.write(42), '42');
        assert.strictEqual(literals.write(true), 'true');
        assert.strictEqual(literals.write(false), 'false');
    });

    test('null → None (rust)', () => {
        assert.strictEqual(literals.write(null), 'None');
    });

    test('string → String::from("…") (rust)', () => {
        assert.strictEqual(literals.write('hi'), 'String::from("hi")');
    });

    test('array → vec![…] (rust)', () => {
        assert.strictEqual(literals.write([1, 2]), 'vec![1, 2]');
    });

    test('nested array → vec![vec![…]] (rust)', () => {
        assert.strictEqual(literals.write([[1, 2]]), 'vec![vec![1, 2]]');
    });

    // ponytail: `[]` → `vec![]` cannot type-infer standalone; upgrade would
    // thread the declared param type through five languages — not now.
    test('empty array → vec![] (rust)', () => {
        assert.strictEqual(literals.write([]), 'vec![]');
    });

    test('object → HashMap::from([(String::from("k"), v), …]) (rust)', () => {
        assert.strictEqual(literals.write({ a: 1 }), 'HashMap::from([(String::from("a"), 1)])');
    });

    test('undefined → None (rust)', () => {
        assert.strictEqual(literals.write(undefined), 'None');
    });

    // ── Hostile-input escaping ───────────────────────────────────────────────
    // Untrusted `.md` test JSON can carry raw control bytes; rustc rejects
    // JSON's own escapes (`\b`, `\f`, bare ``) outright, so the rust
    // path builds its literal from the source string's real characters
    // rather than post-processing JSON.stringify's output.

    test('rust string escapes a raw control character to \\u{…}', () => {
        assert.strictEqual(literals.write(''), 'String::from("\\u{1}")');
    });

    test('rust string escapes a literal backspace to \\u{8}, not JSON\'s \\b', () => {
        assert.strictEqual(literals.write('\b'), 'String::from("\\u{8}")');
    });

    test('rust string escapes a tab via the explicit map', () => {
        assert.strictEqual(literals.write('\t'), 'String::from("\\t")');
    });

    test('rust string escapes an embedded double quote', () => {
        assert.strictEqual(literals.write('say "hi"'), 'String::from("say \\"hi\\"")');
    });

    test('rust string does not corrupt a backslash immediately followed by "b" — the case a regex over JSON.stringify output would mangle', () => {
        const input = 'a' + '\\' + 'b'; // three raw chars: a, backslash, b — NOT the \b escape
        const expected = 'String::from("a' + '\\\\' + 'b")'; // rustc needs \\ to mean one literal backslash
        assert.strictEqual(literals.write(input), expected);
    });

});
