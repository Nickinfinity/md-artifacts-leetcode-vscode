import { SOLUTION_MARKER } from '../../types/constants.js';
import type { ParsedLeetCode } from '../../types/leetcode.types.js';
import { functionNameFor } from '../leetcode-parser.service.js';

/**
 * Python wrapper: `def` + `if __name__ == "__main__":` + `input()`.
 *
 * Layer 1 of the codegen stack — the runnable starting point a solver gets when
 * the artifact declares no `# Setup` block.
 *
 * @param p - Parsed LeetCode artifact (function name, params).
 * @returns Python source containing exactly one `<<SOLUTION>>` marker.
 *
 * @example
 * pythonBoilerplate(parsed); // → 'def twoSum(nums, target):\n\t<<SOLUTION>>\n…'
 */
export function pythonBoilerplate(p: ParsedLeetCode): string {
	const fn     = functionNameFor(p, 'python');
	const params = p.params.map(pa => pa.name).join(', ');
	const reads  = p.params.map(pa => `\t${pa.name} = input()`).join('\n');
	return [
		`def ${fn}(${params}):`,
		`\t${SOLUTION_MARKER}`,
		'',
		'if __name__ == "__main__":',
		reads || '\tpass',
		`\tprint(${fn}(${params}))`,
		'',
	].join('\n');
}
