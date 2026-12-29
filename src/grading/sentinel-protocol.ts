import type { SafeJson } from '../shared/safe-json.js';
import { LEET_SENTINEL } from '../types/constants.js';

/**
 * What a driver printed for one case. Exactly one of `actual` and `error` is set; `actual` is already
 * canonical JSON, written that way in the language of the program.
 *
 * Pattern: DTO
 *
 * @example
 * const outcome: CaseOutcome = { index: 0, actual: '[0,1]', ms: 3 };
 */
export interface CaseOutcome {
	/** Position in the suite, from 0. */
	readonly index: number;
	/** What the function returned. */
	readonly actual?: string;
	/** What the code of the solver threw. */
	readonly error?: string;
	/** How long the case took, measured inside the program. */
	readonly ms: number;
}

/**
 * Reads the outcomes out of the output of a driver, which prints one line per case:
 * `__LEET__{"index":0,"actual":"[0,1]","ms":3}`. The prefix keeps a `print` of the solver from being
 * read as a result. A line cut off by a time limit is no JSON and is skipped, so what was printed
 * before it still counts.
 *
 * Pattern: Adapter
 *
 * @example
 * new SentinelProtocol(new SafeJson()).parse(stdout);
 */
export class SentinelProtocol {
	/**
	 * Takes the parser of the lines.
	 * @param json - Reads each line.
	 * @example
	 * new SentinelProtocol(new SafeJson());
	 */
	constructor(private readonly json: SafeJson) {}

	/**
	 * Gives the outcomes that were printed.
	 * @param stdout - Output of the program, untrusted and possibly cut.
	 * @returns One outcome per whole line with a numeric `index`, in the printed order.
	 * @example
	 * protocol.parse('noise\n__LEET__{"index":0,"actual":"1","ms":2}\n');
	 */
	parse(stdout: string): CaseOutcome[] {
		const outcomes: CaseOutcome[] = [];
		for (const line of stdout.split('\n')) {
			const trimmed = line.trim();
			if (!trimmed.startsWith(LEET_SENTINEL)) { continue; }
			const parsed = this.json.parse<CaseOutcome>(trimmed.slice(LEET_SENTINEL.length));
			if (parsed && typeof parsed.index === 'number') { outcomes.push(parsed); }
		}
		return outcomes;
	}
}
