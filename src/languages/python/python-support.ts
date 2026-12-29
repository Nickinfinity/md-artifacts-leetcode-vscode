import type { LanguageSupport } from '../language-support.js';
import { PythonLiterals } from './python-literals.js';
import { PythonStarter } from './python-starter.js';

/**
 * The Python parts.
 *
 * Pattern: Abstract Factory (concrete)
 *
 * @example
 * new PythonSupport().literals.write([1]);
 */
export class PythonSupport implements LanguageSupport {
	readonly id = 'python';
	readonly literals = new PythonLiterals();
	readonly starter = new PythonStarter();
}
