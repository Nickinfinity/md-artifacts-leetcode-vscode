import type { CargoLibSpec } from './cargo-grammar.js';

/** Edition of every generated manifest. */
const EDITION = '2021';

/**
 * Writes a `Cargo.toml`, for the install of a set and for the project of one Rust run. Every value
 * comes from checked fields, so none can close a string or open a table.
 *
 * Pattern: Builder
 *
 * @example
 * new CargoManifest().render('leet_warm', specs);
 */
export class CargoManifest {
	/**
	 * Gives the text of the manifest.
	 * @param packageName - Two runs share one target folder, so each needs its own name.
	 * @param specs - The crates, in the order of the note.
	 * @returns The text of the file.
	 * @example
	 * manifest.render('leet_ab12', [serde]);
	 */
	render(packageName: string, specs: readonly CargoLibSpec[]): string {
		const dependencies = specs.map(spec => this.dependency(spec)).join('\n');
		return [
			'[package]',
			`name = "${packageName}"`,
			'version = "0.0.0"',
			`edition = "${EDITION}"`,
			'',
			'[dependencies]',
			dependencies,
			'',
		].join('\n');
	}

	/**
	 * Gives the line of one crate.
	 * @param spec - One crate.
	 * @returns Its line under `[dependencies]`.
	 * @example
	 * this.dependency(serde); // 'serde = { version = "^1", features = ["derive"] }'
	 */
	private dependency(spec: CargoLibSpec): string {
		const version = spec.req ?? '*';
		if (spec.features.length === 0) { return `${spec.name} = "${version}"`; }
		const features = spec.features.map(feature => `"${feature}"`).join(', ');
		return `${spec.name} = { version = "${version}", features = [${features}] }`;
	}
}
