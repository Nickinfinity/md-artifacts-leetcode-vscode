import * as assert from 'node:assert';
import { Golden } from './support/golden.js';
import { TemporaryVault } from './support/temporary-vault.js';
import { UnusedExports } from './support/rules/unused-exports.js';

const ALLOWED: readonly string[] = [
	'src/extension.ts#activate', 'src/extension.ts#deactivate',
	'src/ports/vs-choice-prompt.ts#VsChoicePrompt',                  // W8
	'src/ports/vs-editor-settings.ts#VsEditorSettings',              // W8
	'src/ports/vs-editor-tabs.ts#VsEditorTabs',                      // W8
	'src/ports/vs-file-store.ts#VsFileStore',                        // W7
	'src/ports/vs-folder-prompt.ts#VsFolderPrompt',                  // W9
	'src/process/node-process-runner.ts#NodeProcessRunner',          // W3
	'src/services/leetcode-parser.service.ts#defaultPracticeConfig', // W13
	'src/services/leetcode-parser.service.ts#defaultTestConfig',     // W13
	'src/services/yaml-cases.helpers.ts#emitYamlCases',              // W13
];

suite('unused exports', () => {
	let tree: TemporaryVault;
	setup(() => { tree = new TemporaryVault(false); });
	teardown(() => tree.remove());

	test('names what nothing uses and nothing else', () => {
		tree.write('src/lib.ts', [
			'export function imported(): void {}',
			'export function unused(): void {}',
			'export function recursive(n: number): number { return n ? recursive(n - 1) : 0; }',
			'export const ownFile = 1;',
			'export const shorthand = 2;',
			'export const table = { ownFile, shorthand };',
			'export interface TypeOnly { a: string }',
			'export type Inline = string;',
			'export function scripted(): void {}',
			'export function awaited(): void {}',
			'export function testedOnly(): void {}',
			'export function commented(): void {}',
			'export function viaNamespace(): void {}',
			'export function renamed(): void {}',
		].join('\n'));
		tree.write('src/door.ts', "export { imported, renamed as other } from './lib.js';\nexport type { TypeOnly } from './lib.js';\n");
		tree.write('src/main.ts', [
			"import { other as again } from './door.js';",
			"import type { TypeOnly } from './lib.js';",
			"import * as lib from './lib.js';",
			'// commented() and {@link commented}',
			'/** {@link commented} */',
			"const text = 'commented';",
			"const x: TypeOnly = { a: text }; const y: import('./lib.js').Inline = '';",
			'again(); lib.viaNamespace(); void x; void y; void lib.table;',
		].join('\n'));
		tree.write('scripts/run.mjs', "const { scripted } = await import(new URL('../dist/src/lib.js', import.meta.url).href);\nconst load = rel => import(rel);\nconst { awaited: again } = await load('lib.js');\n// testedOnly\nscripted(); again();\n");
		tree.write('test/lib.test.ts', "import { testedOnly } from '../src/lib.js';\ntestedOnly();\n");
		assert.deepStrictEqual(new UnusedExports(tree.root).names(), [
			'src/door.ts#TypeOnly', 'src/door.ts#imported',
			'src/lib.ts#commented', 'src/lib.ts#recursive', 'src/lib.ts#testedOnly', 'src/lib.ts#unused',
		]);
	});

	test('the real tree has only the allowed unused exports', () => {
		assert.deepStrictEqual(new UnusedExports(Golden.repositoryRoot()).names(), ALLOWED);
	});
});
