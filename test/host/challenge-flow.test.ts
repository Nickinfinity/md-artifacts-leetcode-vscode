import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { EditorDriver } from '../support/editor-driver.js';
import { ExtensionRig, type RigEvent, type RigStatusBar } from '../support/extension-rig.js';
import { LoadedExtension } from '../support/loaded-extension.js';
import { TemporaryVault } from '../support/temporary-vault.js';

const NOTE = `---
artifactType: leetcode
leetcodeType: function
title: Add
difficulty: easy
status: unsolved
---
Add two numbers.
\`\`\`yaml leetcode
function: add
params:
  - name: a
    type: int
  - name: b
    type: int
returns: int
\`\`\`
## Tests
\`\`\`json
[{ "input": { "a": 1, "b": 2 }, "expected": 3 }]
\`\`\`
## Final Tests
\`\`\`json
[{ "input": { "a": 2, "b": 5 }, "expected": 7 }]
\`\`\`
# Setup
## JavaScript
\`\`\`javascript
function add(a, b) {
	return 0;
}
\`\`\`
`;

const LOCKED_NOTE = NOTE.replace('## Tests',
	'```yaml leetcode\npractice:\n  timeLimit: 30\n  locked: true\n  options: [noSnippets]\n```\n## Tests');
/** Vault-relative path of the only exercise. */
const NOTE_PATH = 'LeetCode/add.md';

const STARTER = 'function add(a, b) {\n\treturn 0;\n}\n';
const CORRECT = 'function add(a, b) {\n\treturn a + b;\n}\n';
/** Every setting a practice option writes; `github.copilot.enable` is not registered in the host. */
const KEYS = [
	'editor.quickSuggestions', 'editor.suggestOnTriggerCharacters', 'editor.acceptSuggestionOnEnter',
	'editor.tabCompletion', 'editor.inlineSuggest.enabled', 'github.copilot.enable',
	'editor.snippetSuggestions', 'editor.wordBasedSuggestions', 'editor.parameterHints.enabled', 'editor.hover.enabled',
];
const OFF = { other: 'off', comments: 'off', strings: 'off' };
const NO_COMPLETION = { 'editor.quickSuggestions': OFF, 'editor.suggestOnTriggerCharacters': false,
	'editor.acceptSuggestionOnEnter': 'off', 'editor.tabCompletion': 'off' };
const NO_AGENTS = { 'editor.inlineSuggest.enabled': false };
const NO_SNIPPETS = { 'editor.snippetSuggestions': 'none', 'editor.wordBasedSuggestions': 'off' };
const NO_HINTS = { 'editor.parameterHints.enabled': false, 'editor.hover.enabled': false };
const SOLVE = { command: 'solveIt', language: 'javascript', options: ['noCompletion', 'noAiAgents'], timeLimitMinutes: 0 };
const RUN = { command: 'runTests', language: 'javascript' };
const SUBMIT = { command: 'submit', language: 'javascript' };
const CHALLENGE_ON = 'post:{"command":"challengeState","active":true}';
const CHALLENGE_OFF = 'post:{"command":"challengeState","active":false}';
const ALL_PASS = 'notice:information:false:[]:All public tests pass — Submit when ready.';
const CLOSE_ASK = 'notice:warning:true:[Close]:End this challenge? Your progress will be discarded.';
const TAB_CLOSED = 'post:{"command":"challengeState","active":true,"editorOpen":false}';

/** One vault with one exercise, open in the sidebar of the rig, and what a person would see of it. Pattern: Facade */
class ChallengeBench {
	private constructor(readonly rig: ExtensionRig, private readonly vault: TemporaryVault) {}
	/** @param note - Text of the only exercise. @returns The bench, with the exercise on screen. @example await ChallengeBench.open(NOTE); */
	static async open(note: string): Promise<ChallengeBench> {
		const vault = new TemporaryVault();
		vault.write(NOTE_PATH, note);
		const rig = await ExtensionRig.start({ vaultPath: vault.root }).catch((error: unknown) => { vault.remove(); throw error; });
		return new ChallengeBench(rig, vault).orClose(async bench => {
			rig.openSidebar();
			rig.answerPick(rows => rows[0]);
			await rig.run('md-leetcode.open');
			await bench.shows(0, 'html:idle');
		});
	}
	/** @returns The bench with a run started on `NOTE`. @example await ChallengeBench.running(); */
	static async running(): Promise<ChallengeBench> {
		return (await ChallengeBench.open(NOTE)).orClose(async bench => { await bench.send(SOLVE, 'html:running'); });
	}
	/** Stops the rig and removes the vault. @returns Nothing. @example await bench.close(); */
	async close(): Promise<void> {
		try { await this.rig.stop(); } finally { this.vault.remove(); }
	}
	/** Runs a step nobody can clean up after yet: when it fails, the bench closes itself. */
	private async orClose(step: (bench: ChallengeBench) => Promise<void>): Promise<ChallengeBench> {
		try { await step(this); } catch (error) { await this.close(); throw error; }
		return this;
	}
	/** @returns The artifact's text on disk. @example bench.note(); */
	note(): string {
		return this.vault.read(NOTE_PATH);
	}
	/** @returns The artifact with every time and duration replaced. @example bench.stableNote(); */
	stableNote(): string {
		return this.note()
			.replace(/"(solved_at|at)":( ?)"\d{4}-\d\d-\d\dT[\d:.]+Z"/g, '"$1":$2"<time>"')
			.replace(/"duration":( ?)"\d+m\d+s"/g, '"duration":$1"<duration>"');
	}
	/** @returns Paths of the attempt files, oldest first. @example bench.attempts(); */
	attempts(): string[] {
		const dir = path.join(this.rig.storageDir, 'attempts');
		return fs.existsSync(dir) ? fs.readdirSync(dir).sort().map(name => path.join(dir, name)) : [];
	}
	/** @param from - First event. @returns The events as lines, ticks left out. @example bench.seen(0); */
	seen(from: number): string[] {
		return this.rig.events.slice(from)
			.filter(event => !(event.kind === 'post' && event.message.command === 'tick'))
			.map(event => this.line(event));
	}
	/** @param from - First event. @param line - Line waited for. @returns When it is there. @example await bench.shows(0, 'html:idle'); */
	async shows(from: number, line: string): Promise<void> {
		await this.rig.until(line, () => this.seen(from).includes(line));
	}
	/** @param message - Page message. @param line - Its last effect. @returns The mark before it. @example await bench.send(RUN, ALL_PASS); */
	async send(message: object, line: string): Promise<number> {
		const from = this.rig.events.length;
		this.rig.send(message);
		await this.shows(from, line);
		return from;
	}
	/** @returns The newest status bar entry. @example bench.clock().item.text; */
	clock(): RigStatusBar {
		const bar = this.rig.statusBars.at(-1);
		assert.ok(bar, 'no status bar entry');
		return bar;
	}
	/** Asserts everything of the clock entry that does not move. @param text - Expected text. @returns Nothing. @example bench.assertClock(/no limit$/); */
	assertClock(text: RegExp): void {
		const bar = this.clock();
		assert.deepStrictEqual(
			[bar.disposed, bar.alignment, bar.priority, bar.item.command, bar.item.tooltip, bar.item.color, bar.item.backgroundColor],
			[false, vscode.StatusBarAlignment.Left, 100, 'md-leetcode.endChallenge', 'LeetCode: Add — click to end the challenge', undefined, undefined]);
		assert.match(bar.item.text, text);
	}
	/** @param text - New whole text of the newest attempt, not saved. @returns Its document. @example await bench.type(CORRECT); */
	async type(text: string): Promise<vscode.TextDocument> {
		return EditorDriver.type(this.attempts().at(-1) ?? '', text);
	}
	/** One event as a line. */
	private line(event: RigEvent): string {
		if (event.kind === 'notice') {
			return `notice:${event.level}:${event.modal}:[${event.buttons.join()}]:${event.text}`;
		}
		if (event.kind === 'html') { return `html:${/data-phase="(\w+)"/.exec(event.html)?.[1] ?? 'empty'}`; }
		if (event.message.command !== 'testResults') { return `post:${JSON.stringify(event.message)}`; }
		return `results:${/results-summary [^"]*">([^<]+)</.exec(String(event.message.html))?.[1]}`;
	}
}

/** The `# Attempts` section one Submit of `code` appends, times replaced. Pattern: Builder */
class AttemptSection {
	/** @param passed - The verdict. @param code - The graded text. @returns The section. @example AttemptSection.of(true, CORRECT); */
	static of(passed: boolean, code: string): string {
		const meta = `{"at":"<time>","duration":"<duration>","passed":${passed},"bigO":"O(1)","confidence":"high"}`;
		return `\n# Attempts\n\n## javascript\n<!-- attempt: ${meta} -->\n\`\`\`javascript\n${code}\`\`\`\n`;
	}
}

/** The practice settings at user scope. Pattern: Adapter */
class UserSettings {
	/** @returns Key to user value, for every practice key. @example UserSettings.read(); */
	static read(): Record<string, unknown> {
		const config = vscode.workspace.getConfiguration();
		return Object.fromEntries(KEYS.map(key => [key, config.inspect(key)?.globalValue]));
	}
	/** Removes every practice key, then gives `editor.tabCompletion` a value of its own. @returns Nothing. @example await UserSettings.reset('on'); */
	static async reset(tabCompletion: string | undefined): Promise<void> {
		const config = vscode.workspace.getConfiguration();
		for (const key of KEYS.filter(k => k !== 'github.copilot.enable')) {
			await config.update(key, key === 'editor.tabCompletion' ? tabCompletion : undefined, vscode.ConfigurationTarget.Global);
		}
	}
}

suite('a function challenge', () => {
	let bench: ChallengeBench | undefined;
	let before: Record<string, unknown>;

	setup(async () => {
		await UserSettings.reset('on');
		before = UserSettings.read();
		assert.strictEqual(before['editor.tabCompletion'], 'on');
	});
	teardown(async () => {
		try { await bench?.close(); } finally {
			bench = undefined;
			await UserSettings.reset(undefined);
		}
	});
	test('Solve It opens one new file, applies practice and shows the clock', async () => {
		bench = await ChallengeBench.open(NOTE);
		assert.deepStrictEqual(bench.attempts(), []);
		const from = await bench.send(SOLVE, 'html:running');
		assert.deepStrictEqual(bench.seen(from), [CHALLENGE_ON, 'html:running']);
		const first = bench.rig.events[from];
		assert.ok(first.kind === 'post' && first.message.command === 'tick', 'a tick comes before challengeState');
		assert.strictEqual(bench.attempts().length, 1);
		assert.match(path.basename(bench.attempts()[0]), /^leetcode_add_[0-9a-z]+\.js$/);
		assert.strictEqual(fs.readFileSync(bench.attempts()[0], 'utf-8'), STARTER);
		assert.deepStrictEqual(EditorDriver.tabs(), bench.attempts());
		assert.deepStrictEqual(UserSettings.read(), { ...before, ...NO_COMPLETION, ...NO_AGENTS });
		assert.strictEqual(bench.rig.statusBars.length, 1);
		bench.assertClock(/^\$\(watch\) 00:0\d · no limit$/);
		assert.strictEqual(bench.note(), NOTE);
	});
	test('End restores every setting', async () => {
		bench = await ChallengeBench.open(NOTE);
		await bench.send({ ...SOLVE, options: ['noCompletion', 'noAiAgents', 'noSnippets', 'noParameterHints'] }, 'html:running');
		assert.deepStrictEqual(UserSettings.read(), { ...before, ...NO_COMPLETION, ...NO_AGENTS, ...NO_SNIPPETS, ...NO_HINTS });
		const from = bench.rig.events.length;
		await bench.rig.run('md-leetcode.endChallenge');
		assert.deepStrictEqual(UserSettings.read(), before);
		assert.deepStrictEqual(bench.seen(from), [], 'the sidebar is not told');
		assert.strictEqual(bench.clock().disposed, true);
		assert.strictEqual(bench.attempts().length, 1, 'the attempt stays');
		assert.strictEqual(bench.note(), NOTE);
	});
	test('Run Tests posts results and keeps the clock', async () => {
		bench = await ChallengeBench.running();
		const from = await bench.send(RUN, 'results:0 / 1 passed');
		assert.deepStrictEqual(bench.seen(from), ['results:0 / 1 passed']);
		assert.strictEqual(bench.rig.statusBars.length, 1);
		bench.assertClock(/no limit$/);
		assert.deepStrictEqual(UserSettings.read(), { ...before, ...NO_COMPLETION, ...NO_AGENTS });
		assert.strictEqual(bench.note(), NOTE);
	});
	test('Run Tests grades unsaved text', async () => {
		bench = await ChallengeBench.running();
		const doc = await bench.type(CORRECT);
		const from = await bench.send(RUN, ALL_PASS);
		assert.deepStrictEqual(bench.seen(from), ['results:1 / 1 passed', ALL_PASS]);
		assert.strictEqual(doc.isDirty, true);
		assert.strictEqual(fs.readFileSync(bench.attempts()[0], 'utf-8'), STARTER);
		assert.strictEqual(bench.note(), NOTE);
		bench.assertClock(/no limit$/);
	});
	test('Submit green writes solved', async () => {
		bench = await ChallengeBench.running();
		await bench.type(CORRECT);
		const from = await bench.send(SUBMIT, 'html:solved');
		assert.deepStrictEqual(bench.seen(from), [CHALLENGE_OFF, 'post:{"command":"viewState","phase":"solved"}', 'html:solved']);
		const meta = '<!-- meta: { "solved_at": "<time>", "duration": "<duration>" } -->\n';
		// Today the meta comment goes before the first javascript fence: the starter under # Setup.
		assert.strictEqual(bench.stableNote(), NOTE.replace('status: unsolved', 'status: solved')
			.replace('```javascript', `${meta}\`\`\`javascript`)
			+ AttemptSection.of(true, CORRECT));
		assert.deepStrictEqual(UserSettings.read(), before);
		assert.strictEqual(bench.clock().disposed, true);
	});
	test('Submit red writes attempted', async () => {
		bench = await ChallengeBench.running();
		const from = await bench.send(SUBMIT, 'html:attempted');
		assert.deepStrictEqual(bench.seen(from), [CHALLENGE_OFF, 'post:{"command":"viewState","phase":"attempted"}', 'html:attempted']);
		assert.strictEqual(bench.stableNote(), NOTE.replace('status: unsolved', 'status: attempted')
			+ AttemptSection.of(false, STARTER));
		assert.deepStrictEqual(UserSettings.read(), before);
		assert.strictEqual(bench.clock().disposed, true);
	});
	test('Back discards', async () => {
		bench = await ChallengeBench.running();
		await bench.send(SUBMIT, 'html:attempted');
		assert.strictEqual(bench.attempts().length, 1);
		const note = bench.note();
		const from = await bench.send({ command: 'back' }, 'html:empty');
		assert.deepStrictEqual(bench.seen(from), ['html:empty']);
		assert.deepStrictEqual(bench.attempts(), []);
		assert.deepStrictEqual(EditorDriver.tabs(), []);
		assert.strictEqual(bench.note(), note);
		assert.deepStrictEqual(UserSettings.read(), before);
	});
	test('Close: no keeps, yes discards', async () => {
		bench = await ChallengeBench.running();
		const no = await bench.send({ command: 'close' }, CLOSE_ASK);
		assert.deepStrictEqual(bench.seen(no), [CLOSE_ASK]);
		assert.strictEqual(bench.attempts().length, 1);
		assert.deepStrictEqual(EditorDriver.tabs(), bench.attempts());
		bench.assertClock(/no limit$/);
		assert.deepStrictEqual(UserSettings.read(), { ...before, ...NO_COMPLETION, ...NO_AGENTS });
		bench.rig.answerNotice('Close');
		const yes = await bench.send({ command: 'close' }, 'html:empty');
		assert.deepStrictEqual(bench.seen(yes), [CLOSE_ASK, 'html:empty']);
		assert.deepStrictEqual(bench.attempts(), []);
		assert.deepStrictEqual(EditorDriver.tabs(), []);
		assert.strictEqual(bench.clock().disposed, true);
		assert.deepStrictEqual(UserSettings.read(), before);
		assert.strictEqual(bench.note(), NOTE);
	});
	test('a second Solve ends the first', async () => {
		bench = await ChallengeBench.running();
		const [first] = bench.rig.statusBars;
		const from = await bench.send({ ...SOLVE, options: ['noSnippets'] }, 'html:running');
		assert.deepStrictEqual(bench.seen(from), [CHALLENGE_ON, 'html:running']);
		assert.strictEqual(first.disposed, true);
		assert.strictEqual(bench.rig.statusBars.length, 2);
		bench.assertClock(/no limit$/);
		assert.strictEqual(bench.attempts().length, 2);
		assert.deepStrictEqual(UserSettings.read(), { ...before, ...NO_SNIPPETS });
		await bench.rig.run('md-leetcode.endChallenge');
		assert.deepStrictEqual(UserSettings.read(), before);
	});
	test('expiry submits once', async () => {
		bench = await ChallengeBench.open(NOTE);
		const from = await bench.send({ ...SOLVE, timeLimitMinutes: 0.02 }, 'html:running');
		bench.assertClock(/^\$\(watch\) 00:0[12]$/);
		await bench.shows(from, 'html:attempted');
		assert.deepStrictEqual(bench.seen(from), [CHALLENGE_ON, 'html:running',
			'notice:warning:false:[]:Time is up for "Add" — auto-submitting.',
			CHALLENGE_OFF, 'post:{"command":"viewState","phase":"attempted"}', 'html:attempted']);
		assert.strictEqual(bench.note().split('<!-- attempt:').length - 1, 1);
		assert.strictEqual(bench.clock().item.text, '$(watch) time up');
		assert.deepStrictEqual(bench.clock().item.backgroundColor, new vscode.ThemeColor('statusBarItem.warningBackground'));
		assert.strictEqual(bench.clock().disposed, true);
		assert.deepStrictEqual(UserSettings.read(), before);
	});
	test('a locked exercise ignores posted options', async () => {
		bench = await ChallengeBench.open(LOCKED_NOTE);
		const from = await bench.send({ ...SOLVE, options: ['noCompletion'], timeLimitMinutes: 0.02 }, 'html:running');
		assert.deepStrictEqual(bench.seen(from), [CHALLENGE_ON, 'html:running']);
		assert.deepStrictEqual(UserSettings.read(), { ...before, ...NO_SNIPPETS });
		bench.assertClock(/^\$\(watch\) (30:00|29:59)$/);
		assert.strictEqual(bench.note(), LOCKED_NOTE);
	});
	test('a closed tab posts editorOpen false, Submit reads the disk', async () => {
		bench = await ChallengeBench.running();
		assert.ok(await (await bench.type(CORRECT)).save());
		const from = bench.rig.events.length;
		await vscode.window.tabGroups.close(vscode.window.tabGroups.all.flatMap(group => group.tabs));
		await bench.shows(from, TAB_CLOSED);
		assert.deepStrictEqual(bench.seen(from), [TAB_CLOSED]);
		bench.assertClock(/no limit$/);
		assert.strictEqual(fs.readFileSync(bench.attempts()[0], 'utf-8'), CORRECT);
		await bench.send(SUBMIT, 'html:solved');
		assert.match(bench.note(), /status: solved/);
		assert.ok(bench.note().includes(`\`\`\`javascript\n${CORRECT}\`\`\``));
	});
	test('the sidebar comes back running, and idle after solved', async () => {
		bench = await ChallengeBench.running();
		let from = bench.rig.events.length;
		bench.rig.openSidebar();
		assert.deepStrictEqual(bench.seen(from), ['html:running']);
		const page = bench.rig.events[from];
		assert.ok(page.kind === 'html');
		assert.match(page.html, /id="challengeTimer" class="nav-timer">00:\d\d</);
		await bench.rig.until('a tick to the new view', () => bench!.rig.events.slice(from)
			.some(event => event.kind === 'post' && event.message.command === 'tick'));
		await bench.type(CORRECT);
		await bench.send(SUBMIT, 'html:solved');
		from = bench.rig.events.length;
		bench.rig.openSidebar();
		assert.deepStrictEqual(bench.seen(from), ['html:idle']);
	});
	test('notices of a view with no run', async () => {
		bench = await ChallengeBench.open(NOTE);
		const cases: [object, string][] = [
			[RUN, 'notice:warning:false:[]:Start the challenge with "Solve It" first.'],
			[SUBMIT, 'notice:error:false:[]:No javascript attempt found. Press "Solve It" first.'],
			[{ ...SOLVE, language: '' }, 'notice:error:false:[]:Pick a language before starting the challenge.'],
			[{ ...SUBMIT, language: 'cobol' }, 'notice:error:false:[]:Unsupported language: cobol.'],
		];
		for (const [message, notice] of cases) {
			const from = await bench.send(message, notice);
			assert.deepStrictEqual(bench.seen(from), [notice]);
		}
		assert.strictEqual(bench.rig.statusBars.length, 0);
		assert.strictEqual(bench.note(), NOTE);
	});
	test('view options', async () => {
		bench = await ChallengeBench.open(NOTE);
		const extension = await LoadedExtension.ready();
		assert.deepStrictEqual(bench.rig.viewOptions, { webviewOptions: { retainContextWhenHidden: true } });
		assert.strictEqual(bench.rig.sidebarOptions?.enableScripts, true);
		assert.deepStrictEqual(bench.rig.sidebarOptions.localResourceRoots?.map(uri => uri.fsPath), [path.join(extension.extensionPath, 'src', 'ui')]);
	});
});
