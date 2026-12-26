/**
 * Parses text that may be no JSON.
 *
 * Every untrusted text is decoded here: test fences, the `<!-- meta: … -->` and `<!-- attempt: … -->`
 * comments, and the result lines of a test program, where a line cut off by a time limit must be
 * skipped. It only promises not to throw; the caller checks the shape.
 *
 * Pattern: Adapter
 *
 * @example
 * const json = new SafeJson();
 */
export class SafeJson {
	/**
	 * Parses one text.
	 *
	 * @typeParam T - The shape the caller expects and has to check.
	 * @param text - Candidate JSON.
	 * @returns The parsed value, or `null` when the text is not valid JSON.
	 *
	 * @example
	 * json.parse<{ index: number }>('{"index":0}'); // → { index: 0 }
	 * json.parse('{ truncated');                     // → null
	 */
	parse<T = unknown>(text: string): T | null {
		try {
			return JSON.parse(text) as T;
		} catch {
			return null;
		}
	}
}
