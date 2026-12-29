import { LiteralWriter } from '../literal-writer.js';

/**
 * Python literals: `True`, `False` and `None`, the JSON forms else.
 *
 * Pattern: Template Method (concrete)
 *
 * @example
 * new PythonLiterals().write(false); // → 'False'
 */
export class PythonLiterals extends LiteralWriter {
	/** @inheritdoc */
	protected nothing(): string { return 'None'; }
	/** @inheritdoc */
	protected override truth(value: boolean): string { return value ? 'True' : 'False'; }
}
