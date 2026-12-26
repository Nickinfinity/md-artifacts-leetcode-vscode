import * as assert from 'node:assert';
import { LiteralPattern } from '../src/shared/literal-pattern.js';

/**
 * Unit tests for the shared regex-literal escaper used everywhere a
 * function/language name is interpolated into a `RegExp` constructor
 * (`declaresFunction`, the three `function` test envs, the solution-meta
 * fence lookup).
 */
suite('LiteralPattern', () => {
    const literal = new LiteralPattern();

    suite('escape', () => {

        test('escapes every regex-special character', () => {
            const special = '.*+?^${}()|[]\\';
            const re = new RegExp(`^${literal.escape(special)}$`);
            assert.ok(re.test(special));
        });

        test('a name with regex-special chars matches only itself', () => {
            const re = new RegExp(literal.escape('a.b(c)'));
            assert.ok(re.test('a.b(c)'));
            assert.ok(!re.test('axb(c)'));
        });

        test('a plain alphanumeric name is left unchanged', () => {
            assert.strictEqual(literal.escape('twoSum'), 'twoSum');
        });

        test('empty string escapes to empty string', () => {
            assert.strictEqual(literal.escape(''), '');
        });

        test('a bracket-heavy name still matches literally', () => {
            const re = new RegExp(literal.escape('list[i]'));
            assert.ok(re.test('list[i]'));
            assert.ok(!re.test('listXiY'));
        });
    });
});
