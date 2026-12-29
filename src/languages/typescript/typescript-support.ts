import type { LanguageSupport } from '../language-support.js';
import { JavaScriptLiterals } from '../javascript/javascript-literals.js';
import { TypeScriptStarter } from './typescript-starter.js';
import { TypeScriptSyntax } from './typescript-syntax.js';

/**
 * The TypeScript parts. Its literals are those of JavaScript.
 *
 * Pattern: Abstract Factory (concrete)
 *
 * @example
 * new TypeScriptSupport().literals.write([1]);
 */
export class TypeScriptSupport implements LanguageSupport {
	readonly id = 'typescript';
	private readonly types = new TypeScriptSyntax();
	readonly literals = new JavaScriptLiterals();
	readonly starter = new TypeScriptStarter(this.types);
}
