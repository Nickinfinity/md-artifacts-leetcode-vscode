import type { LanguageSupport } from '../language-support.js';
import { RustLiterals } from './rust-literals.js';
import { RustStarter } from './rust-starter.js';
import { RustSyntax } from './rust-syntax.js';

/**
 * The Rust parts.
 *
 * Pattern: Abstract Factory (concrete)
 *
 * @example
 * new RustSupport().literals.write([1]);
 */
export class RustSupport implements LanguageSupport {
	readonly id = 'rust';
	private readonly types = new RustSyntax();
	readonly literals = new RustLiterals();
	readonly starter = new RustStarter(this.types);
}
