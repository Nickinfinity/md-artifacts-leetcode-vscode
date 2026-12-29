import type { FunctionSignature } from '../../exercise/function-signature.js';
import { NodeStarter } from '../node-starter.js';

/**
 * JavaScript starter code. The shared Node program without types.
 *
 * Pattern: Template Method (concrete)
 *
 * @example
 * support.starter.write(new FunctionSignature(parsed, 'javascript'));
 */
export class JavaScriptStarter extends NodeStarter {
	protected readonly linesType = '';
	protected readonly lineParameter = 'l';
	/** @inheritdoc */
	override declare(signature: FunctionSignature, body: string): string { return `${this.head(signature)} {\n\t${body}\n}`; }
	/** @inheritdoc */
	protected head({ name, names }: FunctionSignature): string { return `function ${name}(${names})`; }
}
