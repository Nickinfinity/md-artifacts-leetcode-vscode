import * as assert from 'node:assert';
import { LANGUAGE_TABLES, LanguageCatalog } from 'md-artifacts-client-lib-ts/core';
import { ExerciseLanguages } from '../src/languages/exercise-languages.js';
import { complexity, functionEnvs, languages as supports } from '../src/services/languages.js';
import {
    isLangId,
    LANG_IDS,
    LANGUAGES,
    type LangId,
} from '../src/types/languages.js';

/**
 * The `LANGUAGES` registry is the single source of truth for the runnable-language
 * set. These tests lock it against the answers of `ExerciseLanguages` so
 * the two can never drift (the drift the refactor exists to kill), and pin the id
 * set so a language can't be silently added or dropped without updating this test.
 */
suite('languages registry', () => {
    const languages = new ExerciseLanguages(new LanguageCatalog(LANGUAGE_TABLES));

    test('the runnable set is exactly the five executable languages', () => {
        assert.deepStrictEqual([...LANG_IDS].sort((a, b) => a.localeCompare(b)),
            ['java', 'javascript', 'python', 'rust', 'typescript']);
    });

    test('every entry is keyed by its own id', () => {
        for (const id of LANG_IDS) {
            assert.strictEqual(LANGUAGES[id].id, id);
        }
    });

    test('each fileExt agrees with ExerciseLanguages (no extension drift)', () => {
        for (const id of LANG_IDS) {
            assert.strictEqual(LANGUAGES[id].fileExt, languages.extension(id),
                `fileExt for ${id} drifted from ExerciseLanguages`);
        }
    });

    test('every alias resolves through ExerciseLanguages back to its language', () => {
        for (const id of LANG_IDS) {
            for (const alias of LANGUAGES[id].aliases) {
                assert.strictEqual(languages.resolve(alias), id,
                    `alias '${alias}' does not map to '${id}' in ExerciseLanguages`);
            }
        }
    });

    test('python is the only hash-comment language among the runnable set', () => {
        for (const id of LANG_IDS) {
            const expected = id === 'python' ? '#' : '//';
            assert.strictEqual(LANGUAGES[id].commentPrefix, expected);
        }
    });

    test('detectCmd is a version probe for every language', () => {
        for (const id of LANG_IDS) {
            assert.ok(LANGUAGES[id].detectCmd.includes('--version'),
                `detectCmd for ${id} should be a --version probe`);
        }
    });

    // Exact detect/display values — relocated from the deleted lang-runners test
    // (the runtime toolchain probe now reads these straight from the registry).
    test('java detectCmd and displayName', () => {
        assert.strictEqual(LANGUAGES.java.detectCmd, 'java --version');
        assert.strictEqual(LANGUAGES.java.displayName, 'Java');
    });

    test('python detectCmd and displayName', () => {
        assert.strictEqual(LANGUAGES.python.detectCmd, 'python3 --version');
        assert.strictEqual(LANGUAGES.python.displayName, 'Python');
    });

    test('javascript detectCmd and displayName', () => {
        assert.strictEqual(LANGUAGES.javascript.detectCmd, 'node --version');
        assert.strictEqual(LANGUAGES.javascript.displayName, 'JavaScript');
    });

    test('rust detectCmd and displayName', () => {
        assert.strictEqual(LANGUAGES.rust.detectCmd, 'rustc --version');
        assert.strictEqual(LANGUAGES.rust.displayName, 'Rust');
    });

    // TypeScript's probe is `node`, not `tsc`: the default path type-strips in
    // process and never invokes a compiler, so requiring one would gate the
    // language on a toolchain it does not use.
    test('typescript probes node, not a compiler', () => {
        assert.strictEqual(LANGUAGES.typescript.detectCmd, 'node --version');
        assert.strictEqual(LANGUAGES.typescript.displayName, 'TypeScript');
    });

    test('isLangId narrows runnable ids and rejects everything else', () => {
        assert.ok(isLangId('java'));
        assert.ok(isLangId('python'));
        assert.ok(isLangId('javascript'));
        assert.ok(isLangId('rust'));
        assert.ok(isLangId('typescript'));
        assert.strictEqual(isLangId('ruby'), false);
        assert.strictEqual(isLangId('typescriptreact'), false);
        assert.strictEqual(isLangId(''), false);
    });

    test('isLangId narrows the type for the compiler', () => {
        const raw: string = 'python';
        if (isLangId(raw)) {
            const id: LangId = raw; // compiles only if narrowed
            assert.strictEqual(id, 'python');
        } else {
            assert.fail('python should narrow to LangId');
        }
    });

    // Lists, unlike `Record<LangId, …>`, do not make a missing language a compile error.
    test('every runnable language has a support, an environment and a scanner', () => {
        for (const id of LANG_IDS) {
            assert.ok(supports.find(id), id);
            assert.ok(functionEnvs.some(env => env.language === id), id);
            assert.notStrictEqual(complexity.estimate('', id).notation, 'unknown', id);
        }
    });
});
