import type { LanguageSupport } from '../language-support.js';
import { JavaScriptLiterals } from './javascript-literals.js';
import { JavaScriptStarter } from './javascript-starter.js';

/**
 * The JavaScript parts.
 *
 * Pattern: Abstract Factory (concrete)
 *
 * @example
 * new JavaScriptSupport().literals.write([1]);
 */
export class JavaScriptSupport implements LanguageSupport {
	readonly id = 'javascript';
	readonly literals = new JavaScriptLiterals();
	readonly starter = new JavaScriptStarter();
}
