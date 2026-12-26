import * as assert from 'node:assert';
import { patchFrontmatterField } from '../src/services/frontmatter-patcher.service.js';

suite('frontmatter-patcher.service', () => {
	// ── T1.12: patchFrontmatterField inserts at the canonical index ───────────

	test('T1.12: an absent status lands between difficulty and algorithm, not after tags', () => {
		// This is the behaviour change: 12 of 75 vault artifacts carry no
		// status:, and appending after tags is what makes the first Submit on
		// any of them write an order violation T1.11 then fails.
		const before = [
			'---',
			'artifactType: leetcode',
			'leetcodeType: function',
			'title: X',
			'difficulty: medium',
			'algorithm: kadane',
			'tags: [a, b]',
			'---',
			'Body',
			'',
		].join('\n');
		const after = patchFrontmatterField(before, 'status', 'solved');
		assert.strictEqual(after, [
			'---',
			'artifactType: leetcode',
			'leetcodeType: function',
			'title: X',
			'difficulty: medium',
			'status: solved',
			'algorithm: kadane',
			'tags: [a, b]',
			'---',
			'Body',
			'',
		].join('\n'));
	});

	test('T1.12: a present status is replaced in place, not moved', () => {
		const before = '---\nartifactType: leetcode\ntitle: X\ndifficulty: medium\nstatus: unsolved\nalgorithm: kadane\n---\nBody\n';
		const after = patchFrontmatterField(before, 'status', 'solved');
		assert.strictEqual(after, '---\nartifactType: leetcode\ntitle: X\ndifficulty: medium\nstatus: solved\nalgorithm: kadane\n---\nBody\n');
	});

	test('T1.12: missing neighbours are handled — only artifactType and tags declared', () => {
		// difficulty/status/algorithm all absent: status (index 4) outranks
		// nothing present before tags (index 6), so it lands right before tags.
		const before = '---\nartifactType: leetcode\ntags: [a]\n---\nBody\n';
		const after = patchFrontmatterField(before, 'status', 'solved');
		assert.strictEqual(after, '---\nartifactType: leetcode\nstatus: solved\ntags: [a]\n---\nBody\n');
	});

	test('T1.12: nothing outranks status when it is the last canonical key present — appended at the end', () => {
		const before = '---\nartifactType: leetcode\ntitle: X\n---\nBody\n';
		const after = patchFrontmatterField(before, 'status', 'solved');
		assert.strictEqual(after, '---\nartifactType: leetcode\ntitle: X\nstatus: solved\n---\nBody\n');
	});

	// ── T1.12: hostile frontmatter ─────────────────────────────────────────────

	test('T1.12: HOSTILE — a duplicate status key is fully replaced, not left half-stale', () => {
		// applyScalar is last-wins, so leaving the first occurrence patched and
		// the second (the one the parser actually reads) untouched would make
		// the write a silent no-op from the parser's point of view.
		const before = '---\nartifactType: leetcode\nstatus: unsolved\ntitle: X\nstatus: unsolved\n---\nBody\n';
		const after = patchFrontmatterField(before, 'status', 'solved');
		assert.strictEqual((after.match(/^status:.*$/gm) ?? []).length, 2, 'both lines still exist');
		assert.ok(!after.includes('unsolved'), 'no stale duplicate keeps the old value');
		assert.strictEqual(after, '---\nartifactType: leetcode\nstatus: solved\ntitle: X\nstatus: solved\n---\nBody\n');
	});

	test('T1.12: HOSTILE — a __proto__ frontmatter key survives untouched and unmoved', () => {
		const before = '---\nartifactType: leetcode\ntitle: X\n__proto__: evil\ndifficulty: medium\nalgorithm: kadane\n---\nBody\n';
		const after = patchFrontmatterField(before, 'status', 'solved');
		assert.strictEqual(after, '---\nartifactType: leetcode\ntitle: X\n__proto__: evil\ndifficulty: medium\nstatus: solved\nalgorithm: kadane\n---\nBody\n');
	});

	test('T1.12: HOSTILE — an unknown custom key survives untouched and unmoved', () => {
		const before = '---\nartifactType: leetcode\ntitle: X\nreviewer: nick\ndifficulty: medium\nalgorithm: kadane\n---\nBody\n';
		const after = patchFrontmatterField(before, 'status', 'solved');
		assert.strictEqual(after, '---\nartifactType: leetcode\ntitle: X\nreviewer: nick\ndifficulty: medium\nstatus: solved\nalgorithm: kadane\n---\nBody\n');
	});

	// Both CRLF cases assert the **whole** string. Three loose `assert.ok`s
	// stood here first and could not tell a correct patch from one that wrote
	// a bare `\n` into a CRLF file — mutation-tested: applying the fix left
	// them all passing, so they pinned nothing about line endings at all.
	// A CRLF file must stay CRLF.

	test('T1.12: HOSTILE — CRLF insert keeps every line ending CRLF, including the new one', () => {
		const before = '---\r\nartifactType: leetcode\r\ntitle: X\r\ndifficulty: medium\r\nalgorithm: kadane\r\n---\r\nBody\r\n';
		assert.strictEqual(
			patchFrontmatterField(before, 'status', 'solved'),
			'---\r\nartifactType: leetcode\r\ntitle: X\r\ndifficulty: medium\r\nstatus: solved\r\nalgorithm: kadane\r\n---\r\nBody\r\n',
		);
	});

	test('T1.12: HOSTILE — CRLF replace-in-place keeps the carriage return', () => {
		// `.` matches `\r`, so an `m`-flagged `.*$` swallows it and the
		// replacement puts back a bare `\n`. This is the assertion that catches
		// that, and it is why the pattern uses `[^\r\n]*`.
		const before = '---\r\nartifactType: leetcode\r\nstatus: unsolved\r\n---\r\nBody\r\n';
		assert.strictEqual(
			patchFrontmatterField(before, 'status', 'solved'),
			'---\r\nartifactType: leetcode\r\nstatus: solved\r\n---\r\nBody\r\n',
		);
	});

	test('T1.12: SEC — a field name carrying regex metacharacters cannot match a key it does not name', () => {
		// `patchFrontmatterField` is exported and takes any `string`. Unescaped,
		// `'status.'` compiled to `^status.:` and matched — then destroyed — the
		// unrelated `statusX:` line.
		// Escaped, `status.` matches nothing, so it takes the *insert* path and
		// lands as its own key — `statusX` is left exactly as it was. Unescaped,
		// `^status.:` matched `statusX:` and overwrote it, losing the value.
		const before = '---\nstatusX: a\ntitle: T\n---\nBody\n';
		assert.strictEqual(
			patchFrontmatterField(before, 'status.', 'solved'),
			'---\nstatusX: a\ntitle: T\nstatus.: solved\n---\nBody\n',
		);
	});

	test('T1.12: HOSTILE — no frontmatter at all is returned unchanged', () => {
		const before = 'Just prose, no frontmatter.';
		assert.strictEqual(patchFrontmatterField(before, 'status', 'solved'), before);
	});

	test('T1.12: HOSTILE — frontmatter that is only "---\\n---" still gets the field inserted', () => {
		const before = '---\n---';
		const after = patchFrontmatterField(before, 'status', 'solved');
		assert.strictEqual(after, '---\nstatus: solved\n---');
	});
});
