import { BraceScanner } from '../grading/complexity/brace-scanner.js';
import { ComplexityEstimator } from '../grading/complexity/complexity-estimator.js';
import { KNOWN_CALLS } from '../grading/complexity/known-calls.js';
import { PythonScanner } from '../grading/complexity/python-scanner.js';
import type { BatchEnvironment } from '../grading/environment.js';
import { CandidateBuilder } from '../grading/function/candidate-builder.js';
import type { FunctionEnvParts } from '../grading/function/function-env.js';
import { JavaFunctionEnv } from '../grading/function/java-function-env.js';
import { JavaScriptFunctionEnv } from '../grading/function/javascript-function-env.js';
import { PythonFunctionEnv } from '../grading/function/python-function-env.js';
import { RustCargoLayout } from '../grading/function/rust-cargo-layout.js';
import { RustFunctionEnv } from '../grading/function/rust-function-env.js';
import { TypeScriptFunctionEnv } from '../grading/function/typescript-function-env.js';
import { SentinelProtocol } from '../grading/sentinel-protocol.js';
import { JavaSupport } from '../languages/java/java-support.js';
import { JavaScriptSupport } from '../languages/javascript/javascript-support.js';
import { LanguageRegistry } from '../languages/language-registry.js';
import { PythonSupport } from '../languages/python/python-support.js';
import { RustSupport } from '../languages/rust/rust-support.js';
import { TypeScriptSupport } from '../languages/typescript/typescript-support.js';
import { CargoGrammar } from '../libs/cargo/cargo-grammar.js';
import { CargoManifest } from '../libs/cargo/cargo-manifest.js';
import { LiteralPattern } from '../shared/literal-pattern.js';
import { SafeJson } from '../shared/safe-json.js';
import { libEnvironment } from './libraries.js';

// The objects of the languages for the modules that are still functions: they import a constant and
// call its method. A class never imports this file, it gets the object in its constructor.

const pattern = new LiteralPattern();
const parts: FunctionEnvParts = { libraries: libEnvironment, outcomes: new SentinelProtocol(new SafeJson()), pattern };
const java = new JavaSupport();
const python = new PythonSupport();
const javascript = new JavaScriptSupport();
const rust = new RustSupport();
const typescript = new TypeScriptSupport();

/**
 * Literals and starter code of each runnable language.
 */
export const languages = new LanguageRegistry([java, python, javascript, rust, typescript]);
/**
 * What turns a buffer into a declaration.
 */
export const candidates = new CandidateBuilder(languages, pattern);
/**
 * The function environments, in the order they are registered.
 */
export const functionEnvs: readonly BatchEnvironment[] = [
	new JavaScriptFunctionEnv(javascript.literals, parts), new PythonFunctionEnv(python.literals, parts),
	new JavaFunctionEnv(java.literals, parts),
	new RustFunctionEnv(rust.literals, parts, new RustCargoLayout(new CargoGrammar(), new CargoManifest())),
	new TypeScriptFunctionEnv(typescript.literals, parts),
];
/**
 * The Big-O estimate. The order of the scanners is the order its message lists the languages in.
 */
export const complexity = new ComplexityEstimator([
	new BraceScanner('java', KNOWN_CALLS.java, pattern), new PythonScanner('python', KNOWN_CALLS.python, pattern),
	new BraceScanner('javascript', KNOWN_CALLS.javascript, pattern),
	new BraceScanner('rust', KNOWN_CALLS.rust, pattern, 'char-or-lifetime'),
	new BraceScanner('typescript', KNOWN_CALLS.typescript, pattern),
]);
