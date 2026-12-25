import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { EditorDriver } from '../support/editor-driver.js';
import { ExtensionRig, type RigEvent } from '../support/extension-rig.js';
import { TemporaryVault } from '../support/temporary-vault.js';

/** A `package` graded by `program`: public 2 cases, final 1. The starter is wrong. */
const PROGRAM_NOTE = `---
artifactType: leetcode
leetcodeType: package
title: Tree Sum
difficulty: easy
---

Add two numbers.

\`\`\`yaml leetcode
params:
  - name: a
    type: int
  - name: b
    type: int
returns: int
program:
  channel: argv
\`\`\`

## Tests

\`\`\`json
[ { "input": { "a": 1, "b": 2 }, "expected": 3 }, { "input": { "a": 4, "b": 5 }, "expected": 9 } ]
\`\`\`

## Final Tests

\`\`\`json
[ { "input": { "a": 20, "b": 22 }, "expected": 42 } ]
\`\`\`

## Files

\`\`\`javascript path=main.js
const fs = require('node:fs');
const { add } = require('./lib.js');
fs.writeFileSync(process.env.LEET_OUT, String(add(Number(process.argv[2]), Number(process.argv[3]))));
\`\`\`

\`\`\`javascript path=lib.js
exports.add = () => 0;
\`\`\`
`;

/** The two `lib.js` / `main.js` texts a solver types. */
const SOLVED_LIB = 'exports.add = (a, b) => a + b;\n';
const SOLVED_MAIN = `const fs = require('node:fs');
const { add } = require('./lib.js');
// solved
fs.writeFileSync(process.env.LEET_OUT, String(add(Number(process.argv[2]), Number(process.argv[3]))));
`;

/** A `package` graded by `checks`; `__MARKER__` is a file the first check creates. */
const CHECKS_NOTE = `---
artifactType: leetcode
leetcodeType: package
title: Tree Checks
difficulty: easy
---

Make the answer 42.

\`\`\`yaml leetcode
test:
  checks:
    - name: marker
      kind: build
      argv: ["node", "-e", "require('fs').writeFileSync('__MARKER__', 'ran')"]
    - name: answer
      kind: build
      argv: ["node", "check.js"]
\`\`\`

## Files

\`\`\`javascript path=main.js
module.exports = 0;
\`\`\`

\`\`\`javascript path=check.js role=readonly
process.exit(require('./main.js') === require('./secret.js') ? 0 : 1);
\`\`\`

\`\`\`javascript path=secret.js role=hidden
module.exports = 42;
\`\`\`
`;

/** The same, with a kind no environment implements in the place of the second check. */
const UNKNOWN_KIND_NOTE = CHECKS_NOTE.replace(
	`      kind: build
      argv: ["node", "check.js"]`,
	'      kind: class',
);

/** Vault-relative path of the only exercise. */
const NOTE_PATH = 'LeetCode/tree.md';

const REFUSAL = 'checks declare kind(s) no environment implements yet: class — '
	+ 'the whole artifact is ungradeable, not just the checks that parsed.';

/**
 * One temporary vault with one tree exercise, driven through the sidebar.
 *
 * Pattern: Facade
 */
class TreeExercise {
	private constructor(
		readonly rig: ExtensionRig,
		readonly marker: string,
		private readonly vault: TemporaryVault,
	) {}

	/**
	 * Writes the note, starts the extension, opens the exercise and presses Solve It.
	 *
	 * @param template - Note text; `__MARKER__` becomes a path in the temporary folder.
	 * @returns The exercise with a live challenge.
	 *
	 * @example
	 * const exercise = await TreeExercise.solve(PROGRAM_NOTE);
	 */
	static async solve(template: string): Promise<TreeExercise> {
		const vault = new TemporaryVault();
		const marker = vault.path('marker');
		vault.write(NOTE_PATH, template.replace('__MARKER__', marker));
		const rig = await ExtensionRig.start({ vaultPath: vault.root }).catch((error: unknown) => { vault.remove(); throw error; });
		const exercise = new TreeExercise(rig, marker, vault);
		try { await exercise.begin(); } catch (error) { await exercise.dispose(); throw error; }
		return exercise;
	}

	/** Opens the exercise from the picker and presses Solve It. */
	private async begin(): Promise<void> {
		this.rig.openSidebar();
		this.rig.answerPick(rows => rows[0]);
		await this.rig.run('md-leetcode.open');
		await this.rig.until('the exercise page', () => this.pages(0).some(html => html.includes('Tree ')));
		const mark = this.rig.events.length;
		this.rig.send({ command: 'solveIt', language: 'javascript', options: [], timeLimitMinutes: 0 });
		await this.rig.until('the running page', () => this.pages(mark).length > 0);
	}

	/** The note as it is on disk. */
	text(): string { return this.vault.read(NOTE_PATH); }

	/** Names of the attempt folders and files under the storage folder. */
	attempts(): string[] { return fs.readdirSync(path.join(this.rig.storageDir, 'attempts')); }

	/** Path of a file of the one attempt tree. */
	file(name: string): string {
		return path.join(this.rig.storageDir, 'attempts', this.attempts()[0], name);
	}

	/** Types `text` into a file of the tree and does not save it. */
	async type(name: string, text: string): Promise<vscode.TextDocument> {
		return EditorDriver.type(this.file(name), text);
	}

	/** Presses Run Tests and returns the results it posts. */
	async runTests(): Promise<string> {
		const mark = this.rig.events.length;
		this.rig.send({ command: 'runTests', language: 'javascript' });
		const posted = () => this.since(mark).find(e => e.kind === 'post' && e.message.command === 'testResults');
		await this.rig.until('the test results', () => posted() !== undefined);
		const event = posted();
		return event?.kind === 'post' ? String(event.message.html) : '';
	}

	/** Waits for the notice that follows a green Run Tests and returns every notice so far. */
	async notices(): Promise<string[]> {
		await this.rig.until('a notice', () => this.rig.notices().length > 0);
		return this.rig.notices();
	}

	/** Presses Submit and returns the page rendered with the results. */
	async submit(): Promise<string> {
		const mark = this.rig.events.length;
		this.rig.send({ command: 'submit', language: 'javascript' });
		await this.rig.until('the page with results', () => this.pages(mark).length > 0);
		return this.pages(mark)[0];
	}

	/** Sends `back` or `close` and waits for the empty sidebar. */
	async leave(command: 'back' | 'close'): Promise<void> {
		const mark = this.rig.events.length;
		if (command === 'close') { this.rig.answerNotice('Close'); }
		this.rig.send({ command });
		await this.rig.until('the empty page', () => this.pages(mark).some(html => !html.includes('Tree ')));
	}

	/** Events from `mark` on. */
	since(mark: number): readonly RigEvent[] { return this.rig.events.slice(mark); }

	/** Pages rendered from `mark` on. */
	private pages(mark: number): string[] {
		return this.since(mark).flatMap(e => (e.kind === 'html' ? [e.html] : []));
	}

	/** Stops the extension and removes the vault. */
	async dispose(): Promise<void> {
		try { await this.rig.stop(); } finally { this.vault.remove(); }
	}
}

suite('tree exercises', () => {
	let exercise: TreeExercise | undefined;

	teardown(async () => {
		await exercise?.dispose();
		exercise = undefined;
	});

	test('Solve It opens every file but the hidden ones', async () => {
		exercise = await TreeExercise.solve(CHECKS_NOTE);
		assert.deepStrictEqual(EditorDriver.tabs().sort(), [exercise.file('check.js'), exercise.file('main.js')]);
		assert.ok(fs.existsSync(exercise.file('secret.js')), 'the hidden file is written');
	});

	test('a program package runs its public cases, then all on Submit', async () => {
		exercise = await TreeExercise.solve(PROGRAM_NOTE);
		const before = exercise.text();
		fs.writeFileSync(exercise.file('lib.js'), SOLVED_LIB);

		assert.match(await exercise.runTests(), />2 \/ 2 passed</);
		assert.deepStrictEqual(await exercise.notices(), ['information: All public tests pass — Submit when ready.']);
		assert.strictEqual(exercise.text(), before, 'Run Tests writes nothing');

		assert.match(await exercise.submit(), />3 \/ 3 passed</);
		assert.match(exercise.text(), /^status: solved$/m);
	});

	test('a checks package posts its check results', async () => {
		exercise = await TreeExercise.solve(CHECKS_NOTE);
		const before = exercise.text();

		const red = await exercise.runTests();
		assert.match(red, />1 \/ 2 checks passed</);
		assert.match(red, /<strong>answer<\/strong> &middot; fail/);
		assert.ok(fs.existsSync(exercise.marker), 'the build check ran');
		assert.strictEqual(exercise.text(), before, 'Run Tests writes nothing');

		fs.writeFileSync(exercise.file('main.js'), 'module.exports = 42;\n');
		assert.match(await exercise.runTests(), />2 \/ 2 checks passed</);
		assert.deepStrictEqual(await exercise.notices(), ['information: All public checks pass — Submit when ready.']);
		assert.match(await exercise.submit(), />2 \/ 2 checks passed</);
		assert.match(exercise.text(), /^status: solved$/m);
	});

	test('an unknown kind is refused before anything runs', async () => {
		exercise = await TreeExercise.solve(UNKNOWN_KIND_NOTE);
		const { rig } = exercise;
		const before = exercise.text();

		for (const command of ['runTests', 'submit']) {
			const mark = rig.events.length;
			rig.send({ command, language: 'javascript' });
			// A grading that runs posts results or a page; a refusal posts only the notice.
			await rig.until(`the answer to ${command}`, () => exercise!.since(mark).some(e =>
				e.kind === 'notice' || e.kind === 'html' || (e.kind === 'post' && e.message.command === 'testResults')));
			assert.deepStrictEqual(exercise.since(mark).filter(e => e.kind !== 'post' || e.message.command !== 'tick'), [
				{ kind: 'notice', level: 'error', text: REFUSAL, modal: false, buttons: [] },
			]);
		}
		assert.strictEqual(fs.existsSync(exercise.marker), false, 'no process was started');
		assert.strictEqual(exercise.text(), before, 'the note stays unsolved');
	});

	test('Close deletes the whole folder', async () => {
		for (const command of ['close', 'back'] as const) {
			exercise = await TreeExercise.solve(PROGRAM_NOTE);
			const before = exercise.text();
			assert.strictEqual(exercise.attempts().length, 1);

			await exercise.leave(command);

			assert.deepStrictEqual(exercise.attempts(), [], `${command} during a run`);
			assert.strictEqual(exercise.text(), before);
			await exercise.dispose();
			exercise = undefined;
		}
	});

	test('Back after a red Submit leaves the folder, today', async () => {
		exercise = await TreeExercise.solve(PROGRAM_NOTE);
		const [folder] = exercise.attempts();
		const primary = exercise.file('main.js');
		const other = exercise.file('lib.js');

		assert.match(await exercise.submit(), />0 \/ 3 passed</);
		assert.match(exercise.text(), /^status: attempted$/m);
		await exercise.leave('back');

		assert.strictEqual(fs.existsSync(primary), false, 'the primary file is deleted');
		assert.deepStrictEqual(exercise.attempts(), [folder], 'the folder stays');
		assert.ok(fs.existsSync(other), 'and so does the rest of the tree');
	});

	test('unsaved files are saved before grading', async () => {
		exercise = await TreeExercise.solve(PROGRAM_NOTE);
		const main = await exercise.type('main.js', SOLVED_MAIN);
		const lib = await exercise.type('lib.js', SOLVED_LIB);
		assert.strictEqual(fs.readFileSync(lib.uri.fsPath, 'utf-8'), 'exports.add = () => 0;\n');

		assert.match(await exercise.runTests(), />2 \/ 2 passed</);

		assert.deepStrictEqual([main.isDirty, lib.isDirty], [false, false]);
		assert.strictEqual(fs.readFileSync(main.uri.fsPath, 'utf-8'), SOLVED_MAIN);
		assert.strictEqual(fs.readFileSync(lib.uri.fsPath, 'utf-8'), SOLVED_LIB);
	});
});
