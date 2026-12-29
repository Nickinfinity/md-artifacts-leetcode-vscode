import { LiteralWriter } from '../literal-writer.js';

/**
 * JavaScript literals: the JSON forms. TypeScript writes its cases with them too.
 *
 * Pattern: Template Method (concrete)
 *
 * @example
 * new JavaScriptLiterals().write({ a: 1 }); // → '{"a": 1}'
 */
export class JavaScriptLiterals extends LiteralWriter {
	/** @inheritdoc */
	protected nothing(value: null | undefined): string { return String(value); }
}
