import type { LanguageSupport } from '../language-support.js';
import { JavaLiterals } from './java-literals.js';
import { JavaStarter } from './java-starter.js';
import { JavaSyntax } from './java-syntax.js';

/**
 * The Java parts.
 *
 * Pattern: Abstract Factory (concrete)
 *
 * @example
 * new JavaSupport().literals.write([1]);
 */
export class JavaSupport implements LanguageSupport {
	readonly id = 'java';
	private readonly types = new JavaSyntax();
	readonly literals = new JavaLiterals(this.types);
	readonly starter = new JavaStarter(this.types);
}
