import * as assert from 'node:assert';
import { DurationText } from '../src/shared/duration-text.js';

/**
 * Unit tests for the shared ms → minutes/seconds split and the two thin
 * formatters built on it: `clock` (`MM:SS`, the countdown) and
 * `stamp` (`XmYs`, the solve-duration stamp). The two differ only in
 * rounding direction (ceil vs. floor) — these tests pin that difference down
 * so a future edit to `split` cannot silently swap one format's edge
 * behaviour for the other's.
 */
suite('DurationText', () => {
    const duration = new DurationText();

    suite('split', () => {

        test('floor truncates a partial second', () => {
            assert.deepStrictEqual(duration.split(65_500), { minutes: 1, seconds: 5 });
        });

        test('ceil rounds a partial second up', () => {
            assert.deepStrictEqual(duration.split(500, 'ceil'), { minutes: 0, seconds: 1 });
        });

        test('zero ms is zero minutes and seconds under either mode', () => {
            assert.deepStrictEqual(duration.split(0), { minutes: 0, seconds: 0 });
            assert.deepStrictEqual(duration.split(0, 'ceil'), { minutes: 0, seconds: 0 });
        });
    });

    suite('clock (MM:SS)', () => {

        test('zero renders as 00:00', () => {
            assert.strictEqual(duration.clock(0), '00:00');
        });

        test('sub-minute value pads to two digits', () => {
            assert.strictEqual(duration.clock(5_000), '00:05');
        });

        test('rounds a partial second up rather than truncating to zero', () => {
            assert.strictEqual(duration.clock(500), '00:01');
        });

        test('whole minutes and seconds', () => {
            assert.strictEqual(duration.clock(65_000), '01:05');
        });

        test('hour-plus value overflows past 59 rather than wrapping', () => {
            assert.strictEqual(duration.clock(61 * 60_000), '61:00');
        });
    });

    suite('stamp (XmYs)', () => {

        test('zero renders as 0m0s', () => {
            assert.strictEqual(duration.stamp(0), '0m0s');
        });

        test('sub-minute value has no leading zero padding', () => {
            assert.strictEqual(duration.stamp(5_000), '0m5s');
        });

        test('truncates a partial second rather than rounding up', () => {
            assert.strictEqual(duration.stamp(999), '0m0s');
        });

        test('whole minutes and seconds', () => {
            assert.strictEqual(duration.stamp(192_000), '3m12s');
        });

        test('hour-plus value keeps minutes unbounded', () => {
            assert.strictEqual(duration.stamp(61 * 60_000), '61m0s');
        });
    });
});
