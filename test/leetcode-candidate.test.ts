import * as assert from 'node:assert';
import { candidates } from '../src/services/languages.js';
import { defaultPracticeConfig, defaultTestConfig } from '../src/services/leetcode-parser.service.js';
import type { ParsedLeetCode } from '../src/types/leetcode.types.js';

/**
 * Unit tests for candidate normalisation — what a test environment is handed.
 *
 * The load-bearing property: the result must never be a program that reads
 * stdin. An env supplies arguments as literals, so a stdin-reading wrapper
 * would block on input that never arrives.
 */
suite('leetcode-candidate', () => {

    function fixture(overrides: Partial<ParsedLeetCode> = {}): ParsedLeetCode {
        return {
            title: 'Add', difficulty: 'easy', functionName: 'add', status: 'unsolved',
            leetcodeType: 'function',
            params: [{ name: 'a', type: 'int' }, { name: 'b', type: 'int' }],
            returns: 'int', description: '', examples: [],
            tests: [], finalTests: [], test: defaultTestConfig(),
            setups: [], practice: defaultPracticeConfig(), solutions: [], attempts: [], tags: [],
            ...overrides,
        };
    }

    // ── Is the function already declared? ─────────────────────────────────────

    suite('a function already declared', () => {

        const kept = (language: string, code: string): boolean => candidates.build(fixture(), language, code) === code;

        test('detects a declaration in each language', () => {
            assert.ok(kept('javascript', 'function add(a, b) {}'));
            assert.ok(kept('python', 'def add(a, b):'));
            assert.ok(kept('java', 'public static int add(int a, int b) {}'));
        });

        test('is not fooled by a substring of a longer name', () => {
            assert.ok(!kept('javascript', 'function addTwo(a) {}'));
        });

        test('a bare body declares nothing', () => {
            assert.ok(!kept('javascript', 'return a + b;'));
        });

        test('an empty function name never matches', () => {
            assert.strictEqual(candidates.build(fixture({ functionName: '' }), 'javascript', 'anything()'),
                'function (a, b) {\n\tanything()\n}');
        });
    });

    // ── functions: override ──────────────────────────────────────────────────

    suite('build with a functions: override', () => {

        test('a functions: override is what gets checked for a verbatim declaration', () => {
            const parsed = fixture({ functions: { python: 'ab_check' } });
            const code = 'def ab_check(a, b):\n\treturn a + b';
            assert.strictEqual(candidates.build(parsed, 'python', code), code);
        });

        test('a bare body is wrapped under the overridden name, not functionName', () => {
            const parsed = fixture({ functions: { python: 'ab_check' } });
            const out = candidates.build(parsed, 'python', 'return a + b');
            assert.strictEqual(out, 'def ab_check(a, b):\n\treturn a + b');
        });

        test('a language with no override still falls back to functionName', () => {
            const parsed = fixture({ functions: { python: 'ab_check' } });
            const out = candidates.build(parsed, 'javascript', 'return a + b;');
            assert.strictEqual(out, 'function add(a, b) {\n\treturn a + b;\n}');
        });
    });

    // ── build ─────────────────────────────────────────────────────────────────

    suite('build', () => {

        test('source that already declares the function is used verbatim', () => {
            const code = 'function add(a, b) { return a + b; }';
            assert.strictEqual(candidates.build(fixture(), 'javascript', code), code);
        });

        test('a <<SOLUTION>> marker is consumed rather than passed through', () => {
            const out = candidates.build(fixture(), 'javascript', 'function add() { <<SOLUTION>> }');
            assert.ok(!out.includes('<<SOLUTION>>'));
        });

        test('multiple <<SOLUTION>> markers → only first replaced', () => {
            assert.strictEqual(candidates.build(fixture(), 'javascript', '<<SOLUTION>>\n<<SOLUTION>>'), '\n<<SOLUTION>>');
        });

        test('empty solution → marker line replaced with empty string', () => {
            assert.strictEqual(candidates.build(fixture(), 'javascript', 'before\n<<SOLUTION>>\nafter'), 'before\n\nafter');
        });

        test('a bare JavaScript body is wrapped in a plain declaration', () => {
            const out = candidates.build(fixture(), 'javascript', 'return a + b;');
            assert.strictEqual(out, 'function add(a, b) {\n\treturn a + b;\n}');
        });

        test('a bare Python body is wrapped and indented', () => {
            const out = candidates.build(fixture(), 'python', 'return a + b');
            assert.strictEqual(out, 'def add(a, b):\n\treturn a + b');
        });

        test('a bare Java body is wrapped in a static method with mapped types', () => {
            const out = candidates.build(fixture(), 'java', 'return a + b;');
            assert.ok(out.includes('public static int add(int a, int b) {'));
        });

        test('the wrapper never reads stdin — an env supplies literals', () => {
            for (const lang of ['javascript', 'python', 'java']) {
                const out = candidates.build(fixture(), lang, 'return a + b;');
                assert.ok(!out.includes('readline'), lang);
                assert.ok(!out.includes('input()'), lang);
                assert.ok(!out.includes('Scanner'), lang);
                assert.ok(!out.includes('main('), lang);
            }
        });

        test('an unknown language passes the body through untouched', () => {
            assert.strictEqual(candidates.build(fixture(), 'rust', 'a + b'), 'a + b');
        });
    });
    test('a function name that is not a pattern still builds a candidate', () => {
        assert.ok(candidates.build(fixture({ functionName: 'f(' }), 'javascript', 'return 1;').includes('return 1;'));
    });

});
