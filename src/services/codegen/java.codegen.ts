import { SOLUTION_MARKER } from '../../types/constants.js';
import type { ParsedLeetCode } from '../../types/leetcode.types.js';
import { mapType } from '../leetcode-codegen.service.js';
import { functionNameFor } from '../leetcode-parser.service.js';

/**
 * Java wrapper: imports + `class Main` + signature + Scanner stdin +
 * `System.out.print`.
 *
 * Layer 1 of the codegen stack — the runnable starting point a solver gets when
 * the artifact declares no `# Setup` block.
 *
 * @param p - Parsed LeetCode artifact (function name, params, returns).
 * @returns Java source containing exactly one `<<SOLUTION>>` marker.
 *
 * @example
 * javaBoilerplate(parsed); // → 'import java.util.*;\n\nclass Main {\n\tpublic static int[] twoSum(…'
 */
export function javaBoilerplate(p: ParsedLeetCode): string {
	const fn     = functionNameFor(p, 'java');
	const ret    = mapType(p.returns, 'java');
	const params = p.params.map(pa => `${mapType(pa.type, 'java')} ${pa.name}`).join(', ');
	const readers = p.params.map(pa => `\t\t// read ${pa.name} from sc`).join('\n');
	return [
		'import java.util.*;',
		'',
		'class Main {',
		`\tpublic static ${ret} ${fn}(${params}) {`,
		`\t\t${SOLUTION_MARKER}`,
		'\t}',
		'',
		'\tpublic static void main(String[] args) {',
		'\t\tScanner sc = new Scanner(System.in);',
		readers,
		'\t\tSystem.out.print("");',
		'\t}',
		'}',
		'',
	].join('\n');
}
