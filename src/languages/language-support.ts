import type { LangId } from '../types/languages.js';
import type { LiteralWriter } from './literal-writer.js';
import type { StarterTemplate } from './starter-template.js';

/**
 * What one language gives: its literals and its starter code.
 *
 * Pattern: Abstract Factory
 *
 * @example
 * const literal = new JavaSupport().literals.write([1, 2]); // → 'new int[]{1, 2}'
 */
export interface LanguageSupport {
	readonly id: LangId;
	readonly literals: LiteralWriter;
	readonly starter: StarterTemplate;
}
