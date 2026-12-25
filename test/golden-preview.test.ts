import {
	renderBigOEstimateHtml,
	renderLeetCodeEmptyStateHtml,
	renderLeetCodePreviewHtml,
	renderProjectResultsHtml,
	renderTestResultsHtml,
} from '../src/ui/panels/leetcodePreview.panel.js';
import type { ChallengePhase, ParsedLeetCode, TestResult, TimerTick } from '../src/types/leetcode.types.js';
import { ExerciseBuilder } from './support/exercise-builder.js';
import { Golden } from './support/golden.js';

const CSS = ['webview:/src/ui/styles.css', 'webview:/src/ui/leetcode-preview.css'];
const CSP = 'csp-source';

const FUNCTION = new ExerciseBuilder({
	description: 'Return the indices of the two numbers that add up to `target`.',
	algorithm: 'hash-map',
	examples: [{ input: 'nums = [2,7], target = 9', output: '[0,1]' }],
	finalTests: [{ input: { nums: [1, 1], target: 2 }, expected: [0, 1] }],
	setups: [{ language: 'javascript', code: 'function twoSum(nums, target) {}' }],
	solutions: [{ language: 'javascript', code: 'function twoSum(n, t) { return [0, 1]; }' }],
});

const PACKAGE = new ExerciseBuilder({
	title: 'Counter', leetcodeType: 'package', functionName: '', params: [], returns: '',
	description: 'Build a counter.', tests: [],
	files: [
		{ path: 'src/Counter.jsx', language: 'jsx', role: 'editable', content: 'export default () => null;' },
		{ path: 'src/index.js', language: 'javascript', role: 'readonly', content: '' },
	],
	checks: [
		{ name: 'app builds', kind: 'build', argv: ['tsc'], cases: [], publicCount: 0 },
		{
			name: 'counter', kind: 'dom-assert', file: 'src/Counter.jsx', publicCount: 1,
			cases: [{ input: {}, expected: 1 }, { input: {}, expected: 2 }],
		},
	],
});

const STACK = new ExerciseBuilder({
	title: 'Hello Stack', leetcodeType: 'stack', difficulty: 'medium', functionName: '', params: [], returns: '',
	description: 'Wire `web` to `api`.', tests: [], libs: { python: ['fastapi'], javascript: ['react@18'] },
	files: [
		{ path: 'api/main.py', language: 'python', role: 'editable', content: '' },
		{ path: 'web/server.js', language: 'javascript', role: 'editable', content: '' },
	],
	checks: [{ name: 'web answers', kind: 'http', package: 'web', publicCount: 1, cases: [{ input: {}, expected: 200 }] }],
});

const SHAPES: readonly (readonly [string, ExerciseBuilder])[] = [['function', FUNCTION], ['package', PACKAGE], ['stack', STACK]];

interface PhaseCase {
	readonly name: string;
	readonly phase: ChallengePhase;
	readonly timer?: TimerTick;
	readonly duration?: string;
}

const PHASES: readonly PhaseCase[] = [
	{ name: 'idle', phase: 'idle' },
	{ name: 'running bounded', phase: 'running', timer: { unlimited: false, ms: 179_000 } },
	{ name: 'running unlimited', phase: 'running', timer: { unlimited: true, ms: 65_000 } },
	{ name: 'solved with a time', phase: 'solved', duration: '4m12s' },
	{ name: 'solved without a time', phase: 'solved' },
	{ name: 'attempted', phase: 'attempted' },
];

/** One whole page per exercise variant, all shown idle unless the name says otherwise. */
const VARIANTS: readonly (readonly [string, ParsedLeetCode])[] = [
	['one language', FUNCTION.build()],
	['several languages', FUNCTION.with({
		setups: [{ language: 'js', code: 'function twoSum() {}' }, { language: 'python', code: 'def twoSum(): pass' }],
	}).build()],
	['no language declared', FUNCTION.with({ setups: [], solutions: [] }).build()],
	['no environment for the test type', FUNCTION.with({
		test: { type: 'class', timeoutMs: 5000 }, setups: [{ language: 'java', code: 'int[] twoSum() {}' }], solutions: [],
	}).build()],
	['locked practice', FUNCTION.with({ practice: { options: ['noCompletion'], timeLimitMinutes: 30, locked: true } }).build()],
	['labelled solutions', FUNCTION.with({
		solutions: [
			{ language: 'javascript', label: 'Brute force', code: 'for (;;) {}' },
			{ language: 'javascript', label: 'Hash map', code: 'new Map();' },
		],
	}).build()],
	['no final tests', FUNCTION.with({ finalTests: [] }).build()],
	['library chips', FUNCTION.with({ libs: { javascript: ['lodash@4', '<b>x</b>'], python: ['numpy>=2,<3'], cobol: ['thing'] } }).build()],
	['hostile title', FUNCTION.with({ title: '<script>alert("x")</script> & \'quoted\'', algorithm: '<img src=x onerror=1>' }).build()],
	['description with every mark', FUNCTION.with({
		description: [
			'# Heading', '', 'A paragraph with `code **not bold**`, **bold** and *italic*.', '',
			'- one', '* two', '', '1. first', '2. second', '', '> quoted', '> - inside', '',
			'[web](https://example.com/a?b=1&c=2) [bad](javascript:alert(1)) [rel](./x.md)', '', '<b>raw</b>',
		].join('\n'),
	}).build()],
];

const RESULTS: TestResult[] = [
	{ index: 0, passed: true, input: { nums: [2, 7] }, expected: [0, 1], actual: '[0,1]', duration: 3, kind: 'public' },
	{ index: 1, passed: false, input: { s: '<i>' }, expected: '<e>', actual: '<a>', duration: 4, kind: 'public' },
	{ index: 2, passed: false, input: {}, expected: null, actual: '', duration: 1, error: 'TypeError: <boom>' },
	{ index: 0, passed: false, input: { secret: 1 }, expected: 2, actual: '3', duration: 5, kind: 'final' },
	{ index: 1, passed: true, input: { secret: 4 }, expected: 5, actual: '5', duration: 6, kind: 'final' },
];

const BLOCKS: readonly (readonly [string, string])[] = [
	['test results', renderTestResultsHtml(RESULTS)],
	['test results all passing', renderTestResultsHtml(RESULTS.slice(0, 1))],
	['test results with zero rows', renderTestResultsHtml([])],
	['check results', renderProjectResultsHtml([
		{ name: 'app builds', passed: true },
		{ name: '<counter>', passed: false, detail: 'expected <1> & got 2\nsecond line' },
	])],
	['check results with zero rows', renderProjectResultsHtml([])],
	['big-o', renderBigOEstimateHtml({ notation: 'O(n^2)', confidence: 'medium', reason: '2 nested loops <here>' })],
	['empty state', renderLeetCodeEmptyStateHtml(CSS, CSP)],
];

/**
 * Names and renders what the goldens freeze.
 *
 * Pattern: Facade
 *
 * @example
 * PreviewGoldens.match('idle', PreviewGoldens.page(parsed));
 */
class PreviewGoldens {
	private static readonly golden = new Golden('preview');

	/**
	 * @param state - What the golden shows; spaces become dashes in the file name.
	 * @param html  - What the code gives now.
	 * @returns Nothing; throws on a difference.
	 *
	 * @example
	 * PreviewGoldens.match('empty state', html);
	 */
	static match(state: string, html: string): void {
		this.golden.matches(`${state.replaceAll(' ', '-')}.html`, html);
	}

	/**
	 * @param parsed - Exercise to show.
	 * @param phase  - Challenge phase.
	 * @param timer  - Clock seed, for `running`.
	 * @returns The whole challenge screen.
	 *
	 * @example
	 * PreviewGoldens.page(parsed, 'solved');
	 */
	static page(parsed: ParsedLeetCode, phase: ChallengePhase = 'idle', timer: TimerTick | null = null): string {
		return renderLeetCodePreviewHtml(parsed, CSS, CSP, '', phase, timer);
	}

	/**
	 * @param base     - Exercise of one leetcode type.
	 * @param phase    - A finished run has written its verdict into the note, so the status follows it.
	 * @param duration - Recorded solve time, when the case has one.
	 * @returns The exercise as the extension has it in that phase.
	 *
	 * @example
	 * PreviewGoldens.inPhase(FUNCTION, 'solved', '4m12s');
	 */
	static inPhase(base: ExerciseBuilder, phase: ChallengePhase, duration: string | undefined): ParsedLeetCode {
		const parsed = base.with({ status: phase === 'solved' || phase === 'attempted' ? phase : 'unsolved' }).build();
		if (duration === undefined) { return parsed; }
		return { ...parsed, solutions: [{ language: 'javascript', code: '// solved', duration }] };
	}
}

suite('golden: challenge screen', () => {
	for (const [shape, base] of SHAPES) {
		for (const { name, phase, timer, duration } of PHASES) {
			const state = `${shape} ${name}`;
			test(`golden: ${state}`, () => {
				PreviewGoldens.match(state, PreviewGoldens.page(PreviewGoldens.inPhase(base, phase, duration), phase, timer));
			});
		}
	}

	for (const [state, parsed] of VARIANTS) {
		test(`golden: ${state}`, () => PreviewGoldens.match(state, PreviewGoldens.page(parsed)));
	}

	test('golden: running locked to a chosen language, with results', () => {
		const html = renderLeetCodePreviewHtml(
			VARIANTS[1][1], CSS, CSP, renderTestResultsHtml(RESULTS), 'running', { unlimited: false, ms: 5_000 }, 'python',
		);
		PreviewGoldens.match('running locked to python with results', html);
	});

	for (const [state, html] of BLOCKS) {
		test(`golden: ${state}`, () => PreviewGoldens.match(state, html));
	}
});
