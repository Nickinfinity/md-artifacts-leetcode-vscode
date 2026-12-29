import { createHash } from 'node:crypto';
import * as path from 'node:path';
import type { CargoGrammar } from '../../libs/cargo/cargo-grammar.js';
import type { CargoManifest } from '../../libs/cargo/cargo-manifest.js';
import type { EmittedProgram, EnvContext } from '../environment.js';

/**
 * Builds the Cargo project of a Rust run with libraries.
 *
 * `run` is `cargo run`, not a path into `target/`: `CARGO_TARGET_DIR` points into the shared cache, and
 * naming that place would put a cache path into a command. `compile` builds rather than fetches: the
 * build has its own time limit, while that of `run` is sized for the cases.
 *
 * Pattern: Builder
 *
 * @example
 * new RustCargoLayout(new CargoGrammar(), new CargoManifest()).project(context, '/cache/cargo', plain);
 */
export class RustCargoLayout {
	/**
	 * Takes what reads the crates and what writes the manifest.
	 *
	 * @param grammar  - Reads each `libs.rust` entry.
	 * @param manifest - Writes `Cargo.toml` from the read fields.
	 *
	 * @example
	 * new RustCargoLayout(new CargoGrammar(), new CargoManifest());
	 */
	constructor(private readonly grammar: CargoGrammar, private readonly manifest: CargoManifest) {}
	/**
	 * Turns a plain program into a Cargo one.
	 *
	 * @param ctx    - The run.
	 * @param libDir - The folder of the installed crates.
	 * @param plain  - The `rustc` program: candidate, then driver.
	 * @returns The same two sources in a Cargo project.
	 *
	 * @example
	 * layout.project(context, '/cache/cargo', plain).compile; // → 'cargo build --offline --release --quiet'
	 */
	project(ctx: EnvContext, libDir: string, { files: [candidate, driver] }: EmittedProgram): EmittedProgram {
		const specs = (ctx.parsed.libs?.rust ?? []).map(raw => this.grammar.parse(raw)).flatMap(read => read.ok ? [read.spec] : []);
		return {
			files: [
				{ name: 'Cargo.toml', content: this.manifest.render(this.packageName(libDir, ctx), specs) },
				{ name: path.join('src', 'solution.rs'), content: candidate.content },
				{ name: path.join('src', 'main.rs'), content: driver.content },
			],
			compile: 'cargo build --offline --release --quiet',
			run: 'cargo run --offline --release --quiet',
		};
	}
	/**
	 * A name of this run alone. All runs share one target folder, and two suites with one name would build
	 * over each other's binary and grade the wrong code. A hash, never a text of the exercise.
	 *
	 * @param libDir - The folder of the installed crates.
	 * @param ctx    - The run.
	 * @returns A legal crate name.
	 *
	 * @example
	 * this.packageName('/cache/cargo', context); // → 'leet_5f1c0f7a'
	 */
	private packageName(libDir: string, { code, cases }: EnvContext): string {
		const identity = `${libDir}\n${code}\n${cases.length}`;
		return `leet_${createHash('sha256').update(identity).digest('hex').slice(0, 8)}`;
	}
}
