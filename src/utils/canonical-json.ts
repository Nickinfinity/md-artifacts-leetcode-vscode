import { CanonicalJson } from '../shared/canonical-json.js';

/**
 * `CanonicalJson.write` for the callers that still take a function.
 *
 * @param value - Any JSON-compatible value.
 * @returns Canonical JSON text.
 *
 * @example
 * canonicalJson({ b: 1, a: [2, 3] }); // → '{"a":[2,3],"b":1}'
 */
export function canonicalJson(value: unknown): string { return new CanonicalJson().write(value); }
