import * as assert from 'node:assert';
import {
	renderLeetCodeEmptyStateHtml,
	renderLeetCodePreviewHtml,
} from '../../src/ui/panels/leetcodePreview.panel.js';
import type { ChallengePhase, TimerTick } from '../../src/types/leetcode.types.js';
import { ExerciseBuilder } from '../support/exercise-builder.js';
import { ExtensionRig } from '../support/extension-rig.js';
import { Golden } from '../support/golden.js';
import { PageDriver } from '../support/page-driver.js';

const CSS = ['webview:/src/ui/styles.css'];
const CSP = 'csp-source';
const LANGUAGES = ['javascript', 'python'];
/** Tall enough that every phase of the page can scroll. */
const LONG_DESCRIPTION = Array.from({ length: 200 }, (_, i) => `Paragraph ${i}.`).join('\n\n');
const EXERCISE = new ExerciseBuilder({
	description: LONG_DESCRIPTION,
	setups: LANGUAGES.map(language => ({ language, code: `// ${language} starter` })),
	solutions: LANGUAGES.map(language => ({ language, label: '', code: `// ${language} solution` })),
	libs: { javascript: ['lodash'], python: ['numpy'] },
}).build();
const BLOCKS = ['.setup-block', '.solution-block', '.lib-block']
	.flatMap(block => LANGUAGES.map(language => `${block}[data-language="${language}"]`));

/**
 * Makes the pages under test and writes what a test saw into its golden.
 *
 * Pattern: Factory (pages of one suite)
 */
class Pages {
	private readonly golden = new Golden('interactions');
	private driver: PageDriver | undefined;

	/** Commands the tests of this suite sent to each page. */
	readonly received = { empty: new Set<string>(), preview: new Set<string>(), settings: new Set<string>() };

	/** The challenge page of one phase. */
	preview(phase: ChallengePhase, timer: TimerTick | null = null, activeLangId = ''): string {
		return renderLeetCodePreviewHtml(EXERCISE, CSS, CSP, '', phase, timer, activeLangId);
	}

	/** The running page, locked to python. */
	running(unlimited = false): string {
		return this.preview('running', { unlimited, ms: 179_000 }, 'python');
	}

	/** The settings page, as the extension makes it. */
	async settings(): Promise<string> {
		const rig = await ExtensionRig.start();
		try {
			await rig.run('md-leetcode.settings');
			const html = rig.panels.at(-1)?.html;
			assert.ok(html, 'no settings panel');
			return html;
		} finally {
			await rig.stop();
		}
	}

	/** Opens a driver on the page; `close` ends it. */
	async open(html: string): Promise<PageDriver> {
		this.close();
		this.driver = await PageDriver.open(html);
		return this.driver;
	}

	/** Closes the open page. */
	close(): void {
		this.driver?.close();
		this.driver = undefined;
	}

	/** Compares what a test saw with `<name>.json`. */
	record(name: string, seen: unknown): void {
		this.golden.matches(`${name}.json`, `${JSON.stringify(seen, null, '\t')}\n`);
	}

	/** Sends a page a message and remembers that a test covers its command. */
	async receive(kind: 'preview' | 'settings', page: PageDriver, message: { readonly command: string; readonly [key: string]: unknown }): Promise<void> {
		this.received[kind].add(message.command);
		await page.post(message);
	}

	/** Which of the language blocks the page script has hidden. */
	async hidden(page: PageDriver): Promise<string[]> {
		const hidden: string[] = [];
		for (const selector of BLOCKS) {
			if ((await page.element(selector)).html.split('>')[0].includes('display: none')) { hidden.push(selector); }
		}
		return hidden;
	}

	/** The command names a page script compares a received message with. */
	handled(html: string): string[] {
		return [...html.matchAll(/(?:msg|message)\.command === '(\w+)'/g)].map(match => match[1]).sort((a, b) => a.localeCompare(b));
	}
}

suite('page interactions', () => {
	const pages = new Pages();

	teardown(() => { pages.close(); });

	test('empty page: Open posts open', async () => {
		const page = await pages.open(renderLeetCodeEmptyStateHtml(CSS, CSP));
		await page.click('#openBtn');
		pages.record('empty-open', page.posted);
	});

	test('idle: Solve It posts language, options and limit', async () => {
		const page = await pages.open(pages.preview('idle'));
		await page.click('#solveBtn');
		await page.click('#opt_noCompletion');
		await page.type('#timeLimit', '2.5');
		await page.click('#solveBtn');
		await page.type('#timeLimit', '-5');
		await page.click('#solveBtn');
		await page.type('#timeLimit', '');
		await page.click('#solveBtn');
		pages.record('idle-solve', page.posted);
	});

	test('idle: Back posts back', async () => {
		const page = await pages.open(pages.preview('idle'));
		await page.click('#backBtn');
		pages.record('idle-back', page.posted);
	});

	test('language change posts and hides other blocks', async () => {
		const page = await pages.open(pages.preview('idle'));
		const atStart = await pages.hidden(page);
		await page.type('#langSelector', 'python');
		const python = await pages.hidden(page);
		await page.type('#langSelector', 'javascript');
		const javascript = await pages.hidden(page);
		pages.record('language-change', { atStart, python, javascript, posted: page.posted });
	});

	test('running: Run Tests, Submit, Close post', async () => {
		const page = await pages.open(pages.running());
		const hidden = await pages.hidden(page);
		await page.click('#runTestsBtn');
		await page.click('#submitBtn');
		await page.click('#closeBtn');
		pages.record('running-buttons', { hidden, posted: page.posted });
	});

	test('solved and attempted: Solve It posts', async () => {
		const seen: Record<string, readonly unknown[]> = {};
		for (const phase of ['solved', 'attempted'] as const) {
			const page = await pages.open(pages.preview(phase));
			await page.type('#langSelector', 'python');
			await page.click('#solveBtn');
			await page.click('#backBtn');
			seen[phase] = [...page.posted];
		}
		pages.record('solved-attempted', seen);
	});

	test('testResults replaces the results', async () => {
		const page = await pages.open(pages.running());
		const before = (await page.element('#results')).html;
		await pages.receive('preview', page, { command: 'testResults', html: '<div class="results-summary all-pass">2 / 2 passed</div>' });
		const filled = (await page.element('#results')).html;
		await pages.receive('preview', page, { command: 'testResults' });
		const cleared = (await page.element('#results')).html;
		pages.record('received-test-results', { before, filled, cleared });
	});

	test('challengeState gates Run Tests', async () => {
		const page = await pages.open(pages.running());
		await pages.receive('preview', page, { command: 'challengeState', active: false });
		const inactive = (await page.element('#runTestsBtn')).html;
		await page.click('#runTestsBtn');
		const postedWhileInactive = page.posted.length;
		await pages.receive('preview', page, { command: 'challengeState', active: true });
		const active = (await page.element('#runTestsBtn')).html;
		pages.record('received-challenge-state', { inactive, postedWhileInactive, active });
	});

	test('viewState stamps the phase', async () => {
		const page = await pages.open(pages.running());
		const before = (await page.state()).phase;
		await pages.receive('preview', page, { command: 'viewState', phase: 'solved' });
		const solved = (await page.state()).phase;
		await pages.receive('preview', page, { command: 'viewState' });
		const without = (await page.state()).phase;
		pages.record('received-view-state', { before, solved, without });
	});

	test('tick writes the clock and toggles no limit', async () => {
		const page = await pages.open(pages.running(true));
		const read = async () => ({
			timer: (await page.element('#challengeTimer')).html,
			noLimit: (await page.element('#challengeNoLimit')).html,
			noLimitVisible: (await page.element('#challengeNoLimit')).visible,
		});
		const before = await read();
		await pages.receive('preview', page, { command: 'tick', unlimited: false, ms: 59_001 });
		const bounded = await read();
		await pages.receive('preview', page, { command: 'tick', unlimited: true, ms: 3_600_000 });
		const unlimited = await read();
		pages.record('received-tick', { before, bounded, unlimited });
	});

	test('updatePath shows the vault path', async () => {
		const page = await pages.open(await pages.settings());
		const before = (await page.element('#folderPath')).html;
		await pages.receive('settings', page, { command: 'updatePath', path: '/vault/<b>notes</b>' });
		const after = (await page.element('#folderPath')).html;
		pages.record('received-update-path', { before, after });
	});

	test('updateUseVaultRoot sets the checkbox', async () => {
		const page = await pages.open(await pages.settings());
		const checked = async () => (await page.element('#useVaultRootCheckbox')).checked;
		const before = await checked();
		await pages.receive('settings', page, { command: 'updateUseVaultRoot', value: true });
		const on = await checked();
		await pages.receive('settings', page, { command: 'updateUseVaultRoot', value: false });
		const off = await checked();
		pages.record('received-update-use-vault-root', { before, on, off, posted: page.posted });
	});

	test('an unknown message changes nothing', async () => {
		for (const html of [pages.running(true), await pages.settings()]) {
			const page = await pages.open(html);
			const read = async () => [(await page.element('body')).html, (await page.state()).phase];
			const before = await read();
			await page.post({ command: 'nope', html: 'x', active: false, phase: 'x', ms: 1, path: 'x', value: true });
			assert.deepStrictEqual(await read(), before);
			assert.deepStrictEqual(page.posted, []);
		}
	});

	test('running starts at the top', async () => {
		const page = await pages.open(pages.preview('idle'));
		await page.scrollTo(1500);
		assert.strictEqual((await page.state()).scrollY, 1500, 'the idle page must scroll');
		await page.load(pages.running());
		assert.strictEqual((await page.state()).scrollY, 0);
		await page.scrollTo(1500);
		assert.strictEqual((await page.state()).scrollY, 1500, 'the running page must be tall, else the 0 proves nothing');
	});

	test('settings: both controls post', async () => {
		const page = await pages.open(await pages.settings());
		await page.click('#selectFolderButton');
		await page.click('#useVaultRootCheckbox');
		await page.click('#useVaultRootCheckbox');
		pages.record('settings-controls', page.posted);
	});

	// Last, and only right when the whole suite runs: it asks what the tests above have sent.
	test('every handled command has a test', async () => {
		const covered = Object.values(pages.received).map(commands => [...commands].sort((a, b) => a.localeCompare(b)));
		const scripts = [renderLeetCodeEmptyStateHtml(CSS, CSP), pages.preview('idle'), await pages.settings()];
		assert.deepStrictEqual(scripts.map(html => pages.handled(html)), covered);
	});
});
