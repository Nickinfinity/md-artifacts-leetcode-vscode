import type { BigOConfidence, BigOEstimate } from '../../types/leetcode.types.js';
import type { SourceScanner } from './source-scanner.js';

/**
 * Guesses the Big-O of a candidate from its source: a static heuristic, not an analyser. So each answer
 * carries a confidence and the doubts in words.
 *
 * Pattern: Facade
 *
 * @example
 * new ComplexityEstimator([new BraceScanner('java', calls, pattern)]).estimate(code, 'java').notation; // → 'O(n)'
 */
export class ComplexityEstimator {
	/**
	 * Takes the scanners it may ask.
	 *
	 * @param scanners - One per language it can read; the message for another lists them in this order.
	 *
	 * @example
	 * new ComplexityEstimator(scanners);
	 */
	constructor(private readonly scanners: readonly SourceScanner[]) {}
	/**
	 * Gives the estimate for one candidate.
	 *
	 * @param code         - The candidate.
	 * @param language     - Canonical `languageId`.
	 * @param functionName - Its function, for recursion; without one none is looked for.
	 * @returns Notation, confidence and reason; `unknown` for a language without a scanner.
	 *
	 * @example
	 * estimator.estimate('return 1', 'ruby').notation; // → 'unknown'
	 */
	estimate(code: string, language: string, functionName?: string): BigOEstimate {
		const facts = this.scanners.find(scanner => scanner.language === language)?.scan(code, functionName);
		if (!facts) {
			const known = this.scanners.map(scanner => scanner.language).join(', ');
			return { notation: 'unknown', confidence: 'low', reason: `no Big-O heuristic for language '${language}' — only ${known} are supported` };
		}
		if (facts.recursive && !facts.memoized) {
			return {
				notation: 'O(2^n)?', confidence: 'low',
				reason: `self-recursive call to \`${functionName}\` with no memoization detected; assuming exponential branching`,
			};
		}
		const { notation, reason } = this.classify(facts.maxDepth, facts.sorts);
		const doubts = [
			...(facts.recursive ? [`self-recursive call to \`${functionName}\` appears memoized`] : []),
			...(facts.hasEarlyReturn ? ['an early return/break inside the loop lowers confidence in the worst-case count'] : []),
			...(facts.unknownCost ? ['a library call of unknown cost may hide extra work'] : []),
		];
		return { notation, confidence: this.confidence(doubts.length + (facts.sorts && facts.maxDepth <= 1 ? 1 : 0)), reason: [reason, ...doubts].join('; ') };
	}
	/**
	 * Lowers the confidence with each doubt.
	 *
	 * @param doubts - How many reasons speak against the count.
	 * @returns The tier: one doubt is medium, more are low.
	 *
	 * @example
	 * this.confidence(0); // → 'high'
	 */
	private confidence(doubts: number): BigOConfidence {
		if (doubts === 0) { return 'high'; }
		if (doubts === 1) { return 'medium'; }
		return 'low';
	}
	/**
	 * A sort beats a single loop; two nested loops beat one sort.
	 *
	 * @param maxDepth - Deepest loop nesting.
	 * @param hasSort  - Whether a library sort is called.
	 * @returns Notation and base reason.
	 *
	 * @example
	 * this.classify(1, true).notation; // → 'O(n log n)'
	 */
	private classify(maxDepth: number, hasSort: boolean): { notation: string; reason: string } {
		if (hasSort && maxDepth <= 1) {
			return {
				notation: 'O(n log n)',
				reason: maxDepth === 0
					? 'no explicit loop nesting; a library sort call dominates the cost'
					: '1 loop plus a library sort call; the sort dominates the cost',
			};
		}
		if (maxDepth <= 0) { return { notation: 'O(1)', reason: 'no loop or recursion constructs found' }; }
		if (maxDepth === 1) { return { notation: 'O(n)', reason: 'single loop over the input' }; }
		return { notation: `O(n^${maxDepth})`, reason: `${maxDepth} nested loops (max depth ${maxDepth})` };
	}
}
