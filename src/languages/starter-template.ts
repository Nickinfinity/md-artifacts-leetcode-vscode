import type { FunctionSignature } from '../exercise/function-signature.js';

/**
 * The code a solver starts from when the exercise gives no `# Setup` block, and the declaration put
 * around a bare body.
 *
 * Pattern: Template Method
 *
 * @example
 * new PythonStarter().write(new FunctionSignature(parsed, 'python'));
 */
export abstract class StarterTemplate {
	/**
	 * Writes it in the language.
	 *
	 * @param signature - The asked function.
	 * @returns A runnable wrapper holding one `<<SOLUTION>>` marker.
	 *
	 * @example
	 * new JavaStarter(new JavaSyntax()).write(signature); // → 'import java.util.*;\n\nclass Main {…'
	 */
	abstract write(signature: FunctionSignature): string;
	/**
	 * Declares the function around a bare body. Never the wrapper of `write`: that one reads stdin, and a
	 * driver gives its arguments as literals.
	 *
	 * @param _signature - The asked function.
	 * @param body       - The bare body, e.g. `return a + b;`.
	 * @returns A declaration of the function; here the body as it is, for a language without one.
	 *
	 * @example
	 * new RustStarter(new RustSyntax()).declare(signature, 'a + b'); // → 'a + b'
	 */
	declare(_signature: FunctionSignature, body: string): string { return body; }
}
