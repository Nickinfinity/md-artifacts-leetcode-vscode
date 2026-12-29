import * as assert from 'node:assert';
import { BuiltLanguages } from './support/built-languages.js';
import { defaultPracticeConfig, defaultTestConfig } from '../src/services/leetcode-parser.service.js';
import type { ParsedLeetCode } from '../src/types/leetcode.types.js';

const built = new BuiltLanguages();

/**
 * Unit tests for the starter code and the literals of the built languages.
 */
suite('leetcode-codegen', () => {

    function fixture(overrides: Partial<ParsedLeetCode> = {}): ParsedLeetCode {
        return {
            title:        'Two Sum',
            leetcodeType: 'function',
            difficulty:   'easy',
            functionName: 'twoSum',
            algorithm:    'hash-map',
            status:       'unsolved',
            params:       [
                { name: 'nums',   type: 'int[]' },
                { name: 'target', type: 'int' },
            ],
            returns:      'int[]',
            description:  '',
            examples:     [],
            tests:        [
                { input: { nums: [2, 7], target: 9 }, expected: [0, 1] },
                { input: { nums: [3, 2, 4], target: 6 }, expected: [1, 2] },
            ],
            setups:       [],
            finalTests:   [],
            test:         defaultTestConfig(),
            practice:     defaultPracticeConfig(),
            solutions:    [],
            attempts:     [],
            tags:         [],
            ...overrides,
        };
    }

    // ── starter code — Java ────────────────────────────────────────────

    suite('starter code — Java', () => {
        const out = () => built.starter(fixture(), 'java');

        test('declares class Main', () => assert.ok(/class\s+Main/.test(out())));
        test('imports java.util.*',  () => assert.ok(out().includes('import java.util.*;')));
        test('signature uses mapped param + return types', () => {
            const src = out();
            assert.ok(src.includes('int[] twoSum(int[] nums, int target)'));
        });
        test('main method has Scanner stdin reader', () => {
            const src = out();
            assert.ok(src.includes('public static void main'));
            assert.ok(src.includes('Scanner'));
        });
        test('prints output with System.out.print', () => {
            assert.ok(/System\.out\.print/.test(out()));
        });
        test('contains <<SOLUTION>> marker', () => assert.ok(out().includes('<<SOLUTION>>')));

        test('a functions: override names the method instead of functionName', () => {
            const src = built.starter(fixture({ functions: { java: 'twoSumImpl' } }), 'java');
            assert.ok(src.includes('int[] twoSumImpl(int[] nums, int target)'));
        });
    });

    // ── starter code — Python ──────────────────────────────────────────

    suite('starter code — Python', () => {
        const out = () => built.starter(fixture(), 'python');

        test('declares def with parsed param names', () => {
            const src = out();
            assert.ok(/def\s+twoSum\(nums,\s*target\)/.test(src));
        });

        test('a functions: override names the def instead of functionName', () => {
            const src = built.starter(fixture({ functions: { python: 'two_sum' } }), 'python');
            assert.ok(/def\s+two_sum\(nums,\s*target\)/.test(src));
        });
        test('uses if __name__ == "__main__": entry block', () => {
            assert.ok(out().includes('if __name__ == "__main__":'));
        });
        test('reads stdin via input()', () => {
            assert.ok(out().includes('input()'));
        });
        test('contains <<SOLUTION>> marker', () => assert.ok(out().includes('<<SOLUTION>>')));
    });

    // ── starter code — JavaScript ──────────────────────────────────────

    suite('starter code — JavaScript', () => {
        const out = () => built.starter(fixture(), 'javascript');

        test('declares function with parsed param names', () => {
            const src = out();
            assert.ok(/function\s+twoSum\(nums,\s*target\)/.test(src));
        });
        test('reads stdin via readline / process.stdin', () => {
            const src = out();
            assert.ok(src.includes('process.stdin'));
            assert.ok(src.includes('readline'));
        });
        test('contains <<SOLUTION>> marker', () => assert.ok(out().includes('<<SOLUTION>>')));

        test('a functions: override names the function instead of functionName', () => {
            const src = built.starter(fixture({ functions: { javascript: 'twoSumImpl' } }), 'javascript');
            assert.ok(/function\s+twoSumImpl\(nums,\s*target\)/.test(src));
        });
    });

    // ── literals ─────────────────────────────────────────────────────────

    suite('literals', () => {
        test('number → number literal in all languages', () => {
            assert.strictEqual(built.literals('java').write(42),       '42');
            assert.strictEqual(built.literals('python').write(42),     '42');
            assert.strictEqual(built.literals('javascript').write(42), '42');
        });

        test('string → quoted in Java/JS, quoted in Python', () => {
            assert.strictEqual(built.literals('java').write('hi'),       '"hi"');
            assert.strictEqual(built.literals('javascript').write('hi'), '"hi"');
            assert.strictEqual(built.literals('python').write('hi'),     '"hi"');
        });

        test('int array → new int[]{…} for Java, [..] for Python/JS', () => {
            assert.strictEqual(built.literals('java').write([1, 2, 3]),       'new int[]{1, 2, 3}');
            assert.strictEqual(built.literals('python').write([1, 2, 3]),     '[1, 2, 3]');
            assert.strictEqual(built.literals('javascript').write([1, 2, 3]), '[1, 2, 3]');
        });

        test('nested array → nested literal for Python and JavaScript', () => {
            assert.strictEqual(built.literals('python').write([[1, 2], [3]]),     '[[1, 2], [3]]');
            assert.strictEqual(built.literals('javascript').write([[1, 2], [3]]), '[[1, 2], [3]]');
        });

        test('Java array literals carry a real element type', () => {
            // `new Object[]{new int[]{…}}` does not compile against an `int[][]` param.
            assert.strictEqual(
                built.literals('java').write([[1, 2], [3]]),
                'new int[][]{new int[]{1, 2}, new int[]{3}}',
            );
            assert.strictEqual(built.literals('java').write(['a', 'b']),   'new String[]{"a", "b"}');
            assert.strictEqual(built.literals('java').write([true, false]), 'new boolean[]{true, false}');
            assert.strictEqual(built.literals('java').write([1.5, 2.5]),    'new double[]{1.5, 2.5}');
        });

        test('a heterogeneous or untyped empty Java array degrades to Object[]', () => {
            assert.strictEqual(built.literals('java').write([]),       'new Object[]{}');
            assert.strictEqual(built.literals('java').write([1, 'a']), 'new Object[]{1, "a"}');
        });

        /**
         * An empty array has no contents to infer from, so the declared
         * parameter type is the only thing that can name its element type.
         * Without it `[]` rendered `new Object[]{}`, which does not convert to
         * `int[]` — so *any* Java exercise with an empty-array case failed to
         * compile, and "no items" is the first edge case anyone writes.
         */
        test('an empty Java array takes its element type from the declared param', () => {
            assert.strictEqual(built.literals('java').write([], 'int[]'),    'new int[]{}');
            assert.strictEqual(built.literals('java').write([], 'string[]'), 'new String[]{}');
            assert.strictEqual(built.literals('java').write([], 'bool[]'),   'new boolean[]{}');
            assert.strictEqual(built.literals('java').write([], 'int[][]'),  'new int[][]{}');
        });

        test('a declared type never overrides what the contents already prove', () => {
            assert.strictEqual(built.literals('java').write([1, 2], 'int[]'), 'new int[]{1, 2}');
            assert.strictEqual(
                built.literals('java').write([[1], [2]], 'int[][]'),
                'new int[][]{new int[]{1}, new int[]{2}}',
            );
        });

        test('a declared non-array type changes nothing', () => {
            assert.strictEqual(built.literals('java').write([], 'int'), 'new Object[]{}');
            assert.strictEqual(built.literals('python').write([], 'int[]'), '[]');
            assert.strictEqual(built.literals('rust').write([], 'int[]'), 'vec![]');
        });

        test('object → JSON for JS, dict for Python', () => {
            assert.strictEqual(built.literals('javascript').write({ a: 1 }), '{"a": 1}');
            assert.strictEqual(built.literals('python').write({ a: 1 }),     '{"a": 1}');
        });
    });

});
