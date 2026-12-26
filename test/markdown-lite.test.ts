import * as assert from 'node:assert';
import { Html } from 'md-artifacts-client-lib-ts/html';
import { MarkdownView } from '../src/screens/parts/markdown-view.js';

/**
 * Unit tests for `MarkdownView`.
 *
 * The artifact description is untrusted `.md` — every case here doubles as a
 * security check: the output must never carry markup the source did not earn
 * through the supported subset.
 */
suite('MarkdownView', () => {
    const view = new MarkdownView(new Html());

    suite('blocks', () => {

        test('a paragraph is wrapped in <p>, soft line breaks joined', () => {
            assert.strictEqual(view.render('one\ntwo'), '<p>one two</p>');
        });

        test('a blank line starts a new paragraph', () => {
            assert.strictEqual(view.render('one\n\ntwo'), '<p>one</p><p>two</p>');
        });

        test('empty source renders nothing', () => {
            assert.strictEqual(view.render('   \n\n  '), '');
        });

        test('a dash list becomes a <ul>', () => {
            assert.strictEqual(view.render('- a\n- b'), '<ul><li>a</li><li>b</li></ul>');
        });

        test('a star list becomes a <ul> too', () => {
            assert.strictEqual(view.render('* a'), '<ul><li>a</li></ul>');
        });

        test('a numbered list becomes an <ol>', () => {
            assert.strictEqual(view.render('1. a\n2. b'), '<ol><li>a</li><li>b</li></ol>');
        });

        test('a quote becomes a <blockquote> with its markers stripped', () => {
            assert.strictEqual(view.render('> note\n> more'), '<blockquote><p>note more</p></blockquote>');
        });

        test('a heading becomes an <h4> whatever its level', () => {
            assert.strictEqual(view.render('### Files'), '<h4>Files</h4>');
        });

        test('list, paragraph and quote can follow each other without a blank line', () => {
            assert.strictEqual(
                view.render('intro\n- a\n> q'),
                '<p>intro</p><ul><li>a</li></ul><blockquote><p>q</p></blockquote>',
            );
        });

    });

    suite('inline', () => {

        test('backticks become <code>', () => {
            assert.strictEqual(view.render('use `npm ci`'), '<p>use <code>npm ci</code></p>');
        });

        test('double asterisks become <strong>', () => {
            assert.strictEqual(view.render('**loud**'), '<p><strong>loud</strong></p>');
        });

        test('single asterisks become <em>', () => {
            assert.strictEqual(view.render('*soft*'), '<p><em>soft</em></p>');
        });

        test('an http link becomes an anchor', () => {
            assert.strictEqual(
                view.render('[docs](https://example.com/a)'),
                '<p><a href="https://example.com/a">docs</a></p>',
            );
        });

        test('markdown inside a code span stays literal', () => {
            assert.strictEqual(view.render('`a **b**`'), '<p><code>a **b**</code></p>');
        });

    });

    suite('SECURITY: nothing but the supported subset reaches the webview', () => {

        test('raw HTML in the source is escaped, never passed through', () => {
            assert.strictEqual(
                view.render('<img src=x onerror=alert(1)>'),
                '<p>&lt;img src=x onerror=alert(1)&gt;</p>',
            );
        });

        test('a script tag inside a code span is escaped too', () => {
            assert.strictEqual(
                view.render('`<script>alert(1)</script>`'),
                '<p><code>&lt;script&gt;alert(1)&lt;/script&gt;</code></p>',
            );
        });

        test('a javascript: link renders as plain text, never as an anchor', () => {
            const html = view.render('[click](javascript:alert)');
            assert.ok(!html.includes('<a '), `anchor emitted for a javascript: URL: ${html}`);
            assert.ok(!html.includes('javascript:'), `javascript: URL survived: ${html}`);
            assert.strictEqual(html, '<p>click</p>');
        });

        test('a data: link renders as plain text too', () => {
            assert.strictEqual(view.render('[x](data:text/html,<b>)'), '<p>x</p>');
        });

        test('a relative link renders as plain text — it resolves to nothing in a webview', () => {
            assert.strictEqual(view.render('[spec](../../docs/plan.md)'), '<p>spec</p>');
        });

        test('a javascript: link stays without an anchor in any case, block and nesting', () => {
            const html = view.render('- [a](JavaScript:x)\n> [b](vbscript:x)\n> - **[c](javascript:x)**\n\n# [d](data:x)');
            assert.strictEqual(html, '<ul><li>a</li></ul><blockquote><p>b</p><ul><li><strong>c</strong></li></ul></blockquote><h4>d</h4>');
        });

        test('quotes in a link label cannot break out of the attribute', () => {
            assert.strictEqual(
                view.render('["a](https://x.test)'),
                '<p><a href="https://x.test">&quot;a</a></p>',
            );
        });

    });

});
