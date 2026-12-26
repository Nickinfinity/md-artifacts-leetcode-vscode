import * as assert from 'node:assert';
import { LanguageCatalog, LANGUAGE_TABLES } from 'md-artifacts-client-lib-ts/core';
import { ExerciseLanguages } from '../src/languages/exercise-languages.js';

/**
 * Unit tests for the fence-language ↔ file-extension mapping that decides what
 * the temp exercise file is called.
 */
suite('ExerciseLanguages', () => {

    const languages = new ExerciseLanguages(new LanguageCatalog(LANGUAGE_TABLES));

    suite('resolve', () => {

        test('aliases short forms to canonical language ids', () => {
            assert.strictEqual(languages.resolve('js'), 'javascript');
            assert.strictEqual(languages.resolve('py'), 'python');
            assert.strictEqual(languages.resolve('rs'), 'rust');
            assert.strictEqual(languages.resolve('c#'), 'csharp');
        });

        test('python3 is Python, in any case', () => {
            assert.strictEqual(languages.resolve('python3'), 'python');
            assert.strictEqual(languages.resolve(' Python3 '), 'python');
        });

        test('is case-insensitive and trims', () => {
            assert.strictEqual(languages.resolve('  JavaScript '), 'javascript');
            assert.strictEqual(languages.resolve('Python'), 'python');
        });

        test('passes canonical ids through unchanged', () => {
            assert.strictEqual(languages.resolve('java'), 'java');
            assert.strictEqual(languages.resolve('go'), 'go');
        });

        test('empty input falls back to plaintext', () => {
            assert.strictEqual(languages.resolve(''), 'plaintext');
            assert.strictEqual(languages.resolve('   '), 'plaintext');
        });
    });

    suite('extension', () => {

        test('maps known language ids to their extension', () => {
            assert.strictEqual(languages.extension('javascript'), 'js');
            assert.strictEqual(languages.extension('typescript'), 'ts');
            assert.strictEqual(languages.extension('python'), 'py');
            assert.strictEqual(languages.extension('csharp'), 'cs');
            assert.strictEqual(languages.extension('java'), 'java');
        });

        test('unknown but filename-safe ids become their own extension', () => {
            assert.strictEqual(languages.extension('nim'), 'nim');
        });

        test('unsafe ids fall back to txt', () => {
            assert.strictEqual(languages.extension('c#'), 'txt');
            assert.strictEqual(languages.extension('objective c'), 'txt');
        });
    });

    suite('runnable', () => {

        test('folds the two React languages onto the ones that run', () => {
            assert.strictEqual(languages.runnable('javascriptreact'), 'javascript');
            assert.strictEqual(languages.runnable('typescriptreact'), 'typescript');
        });

        test('leaves every other id as it is', () => {
            for (const id of ['python', 'plaintext', 'jsx', '', '__proto__', 'constructor']) {
                assert.strictEqual(languages.runnable(id), id);
            }
        });
    });

    suite('the answers of the tables that stood here before the package', () => {

        const aliases: Readonly<Record<string, string>> = {
            js: 'javascript', node: 'javascript', mjs: 'javascript', cjs: 'javascript', jsx: 'javascriptreact',
            ts: 'typescript', tsx: 'typescriptreact', py: 'python', py3: 'python', python3: 'python',
            rb: 'ruby', rs: 'rust', golang: 'go', sh: 'shellscript', shell: 'shellscript', bash: 'shellscript',
            zsh: 'shellscript', yml: 'yaml', md: 'markdown', 'c++': 'cpp', 'c#': 'csharp', cs: 'csharp',
            kt: 'kotlin', ps1: 'powershell', htm: 'html',
        };
        const extensions: Readonly<Record<string, string>> = {
            javascript: 'js', javascriptreact: 'jsx', typescript: 'ts', typescriptreact: 'tsx', python: 'py',
            ruby: 'rb', rust: 'rs', go: 'go', java: 'java', csharp: 'cs', cpp: 'cpp', c: 'c', kotlin: 'kt',
            swift: 'swift', php: 'php', shellscript: 'sh', powershell: 'ps1', yaml: 'yml', json: 'json',
            html: 'html', css: 'css', scss: 'scss', sql: 'sql', markdown: 'md', xml: 'xml',
            dockerfile: 'dockerfile', plaintext: 'txt',
        };

        test('every alias', () => {
            assert.deepStrictEqual(Object.fromEntries(Object.keys(aliases).map(name => [name, languages.resolve(name)])), aliases);
        });

        test('every extension', () => {
            assert.deepStrictEqual(Object.fromEntries(Object.keys(extensions).map(id => [id, languages.extension(id)])), extensions);
        });

        test('Objective-C has the long names of the package, on purpose', () => {
            const names = ['objc', 'objective-c', 'objcpp', 'objective-cpp'];
            assert.deepStrictEqual(names.map(name => languages.resolve(name)), ['objective-c', 'objective-c', 'objective-cpp', 'objective-cpp']);
            assert.deepStrictEqual(names.map(name => languages.extension(languages.resolve(name))), ['m', 'm', 'mm', 'mm']);
        });
    });

    // ── Prototype reach-through ───────────────────────────────────────────────
    // A fence info-string is untrusted text. Both tables are plain object
    // literals, so an unguarded `TABLE[key]` hands back `Object.prototype` for
    // these keys — an object where a string was promised, which then stringifies
    // as "[object Object]" into a language id or a filename.

    suite('inherited keys never resolve through the prototype', () => {

        const inherited = ['__proto__', 'constructor', 'toString', 'hasOwnProperty'];

        test('resolve returns the key itself, never an object', () => {
            for (const key of inherited) {
                assert.strictEqual(typeof languages.resolve(key), 'string', key);
                assert.strictEqual(languages.resolve(key), key.toLowerCase());
            }
        });

        test('extension falls back rather than returning an object', () => {
            for (const key of inherited) {
                const ext = languages.extension(key);
                assert.strictEqual(typeof ext, 'string', key);
                assert.ok(/^[a-z0-9]+$|^txt$/.test(ext), `${key} → ${ext}`);
            }
        });
    });
});
