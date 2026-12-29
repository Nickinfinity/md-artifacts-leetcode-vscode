import * as assert from 'node:assert';
import * as path from 'node:path';
import {
	DocCommentRule, LayerRule, LooseFunctionRule, ModuleStateRule, OneDoorRule, PatternDocRule, RuleReport, SourceUnit,
	type Door, type Layer, type RuleViolation,
} from 'md-artifacts-client-lib-ts/testing';
import { KNOWN_VIOLATIONS } from './architecture.allowlist.js';
import { Golden } from './support/golden.js';
import { IdentifierDoorRule } from './support/rules/identifier-door-rule.js';

const SRC = path.join(Golden.repositoryRoot(), 'src');
const PACKAGE = 'md-artifacts-client-lib-ts';

/** The folders that later waves empty. */
const OLD = ['commands/', 'services/', 'types/', 'ui/', 'utils/'];
/** The folders where the classes live. */
const NEW = ['exercise/', 'grading/', 'languages/', 'libs/', 'ports/', 'process/', 'screens/', 'shared/'];
/** The only files that may call VS Code, next to the old ones. */
const ADAPTERS = ['editor-tabs', 'editor-settings', 'choice-prompt', 'folder-prompt', 'file-store'].map(name => `ports/vs-${name}.ts`);

/** What each folder may import. A file in no layer is a violation, so a new folder needs a row. */
const LAYERS: readonly Layer[] = [
	{ path: 'extension.ts', mayImport: ['vscode', ...OLD] },
	{ path: 'commands/', mayImport: ['node:', 'vscode', PACKAGE, ...OLD, ...NEW] },
	{ path: 'ui/', mayImport: ['node:', 'vscode', PACKAGE, ...OLD, ...NEW] },
	{
		path: 'services/',
		mayImport: ['node:', 'vscode', `${PACKAGE}/core`, `${PACKAGE}/html`, 'commands/', 'services/', 'types/', 'utils/', ...NEW],
	},
	{ path: 'utils/', mayImport: ['shared/', 'screens/', `${PACKAGE}/html`, 'utils/'] },
	{ path: 'types/', mayImport: ['types/'] },
	{ path: 'ports/', mayImport: ['ports/', `${PACKAGE}/vscode`] },
	...ADAPTERS.map(file => ({ path: file, mayImport: ['vscode', 'ports/'] })),
	{ path: 'process/', mayImport: ['node:', 'ports/'] },
	{ path: 'shared/', mayImport: ['shared/'] },
	{ path: 'exercise/', mayImport: ['exercise/', 'types/'] },
	{ path: 'languages/', mayImport: [`${PACKAGE}/core`, 'exercise/', 'languages/', 'types/'] },
	{ path: 'screens/', mayImport: [`${PACKAGE}/html`, 'screens/'] },
	{ path: 'libs/', mayImport: ['node:', `${PACKAGE}/html`, 'languages/', 'libs/', 'ports/', 'shared/', 'types/'] },
	{ path: 'grading/', mayImport: ['node:', 'exercise/', 'grading/', 'languages/', 'libs/', 'shared/', 'types/'] },
];

/**
 * Only `src/process/` starts a process. The name as a string covers every form: an import, and
 * `process.getBuiltinModule('child_process')`, which is none.
 */
const DOORS: readonly Door[] = [
	{ kind: 'string', match: /^(?:node:)?(?:child_process|cluster|process_wrap|spawn_sync)$/, owners: ['process/'] },
];

const VSCODE_DOOR = new IdentifierDoorRule('vscode', ['window', 'workspace', 'commands', 'languages'], ADAPTERS);

suite('architecture', () => {
	const lines = (found: readonly RuleViolation[]): string[] => found.map(v => `${v.path}:${v.line} ${v.rule} ${v.subject}`);

	test('the identifier door sees a call, but no type and no comment', () => {
		const text = [
			"import * as vscode from 'vscode';",
			'// vscode.window.showErrorMessage()',
			'export type Part = Pick<typeof vscode.window, \'showQuickPick\'>;',
			"void vscode.window.showInformationMessage('vscode.workspace');",
		].join('\n');
		assert.deepStrictEqual(lines(VSCODE_DOOR.check(new SourceUnit('services/a.ts', text))), ['services/a.ts:4 identifier-door vscode.window']);
		assert.deepStrictEqual(VSCODE_DOOR.check(new SourceUnit('ports/vs-choice-prompt.ts', text)), []);
	});

	test('the identifier door sees another name of the module, and a member taken out of it', () => {
		const text = [
			"import * as vs from 'vscode';",
			"import { commands as run, type window, Uri } from 'vscode';",
			"vs['workspace'].fs; vs.Uri.file('/a'); void run; void Uri;",
			'const { languages, env: { clipboard } } = vs;',
			"import vscode = require('vscode');",
			'const { window: view } = vscode;',
			'const other = { window: 1 }; other.window;',
		].join('\n');
		assert.deepStrictEqual(VSCODE_DOOR.check(new SourceUnit('a.ts', text)).map(v => `${v.line} ${v.subject}`),
			['2 vscode.commands', '3 vscode.workspace', '4 vscode.languages', '6 vscode.window']);
	});

	test('src/ keeps the design rules, but for the known violations', () => {
		const rules = [
			new PatternDocRule(), new LooseFunctionRule(), new ModuleStateRule(), new OneDoorRule(DOORS), new LayerRule(LAYERS), VSCODE_DOOR,
		];
		const { scanned, violations } = new RuleReport(rules, KNOWN_VIOLATIONS).run(SRC);
		assert.ok(scanned.includes('extension.ts'));
		assert.deepStrictEqual(lines(violations), []);
	});

	test('every class of a new folder is documented', () => {
		const { violations } = new RuleReport([new DocCommentRule()]).run(SRC);
		const old = ['extension.ts', ...OLD];
		assert.deepStrictEqual(lines(violations.filter(({ path: file }) => !new SourceUnit(file, '').within(old))), []);
	});
});
