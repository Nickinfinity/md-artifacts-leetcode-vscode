import { LANGUAGE_TABLES, LanguageCatalog } from 'md-artifacts-client-lib-ts/core';
import { Html } from 'md-artifacts-client-lib-ts/html';
import { ExerciseLanguages } from '../../src/languages/exercise-languages.js';
import { CargoEcosystem } from '../../src/libs/cargo/cargo-ecosystem.js';
import type { Ecosystem } from '../../src/libs/ecosystem.js';
import { EcosystemRegistry } from '../../src/libs/ecosystem-registry.js';
import { LibCache } from '../../src/libs/lib-cache.js';
import { MavenEcosystem } from '../../src/libs/maven/maven-ecosystem.js';
import { PipEcosystem } from '../../src/libs/pip/pip-ecosystem.js';
import { PnpmEcosystem } from '../../src/libs/pnpm/pnpm-ecosystem.js';
import { WarmProbe } from '../../src/libs/warm-probe.js';
import type { ProcessRunner } from '../../src/ports/process-runner.js';
import { SafeJson } from '../../src/shared/safe-json.js';
import type { LibEcosystem } from '../../src/types/languages.js';
import { ScriptedProcesses } from './scripted-processes.js';

/**
 * The library classes of a test, over a process runner that the test chooses.
 *
 * Pattern: Facade
 *
 * @example
 * const rig = new LibraryRig(new ScriptedProcesses(effect));
 */
export class LibraryRig {
	readonly ecosystems: EcosystemRegistry;
	readonly cache: LibCache;

	/**
	 * @param processes - What installs run on; by default nothing is started.
	 * @param ecosystems - Registries of the test's own, instead of the four real ones.
	 */
	constructor(processes: ProcessRunner = new ScriptedProcesses(), ecosystems?: readonly Ecosystem[]) {
		this.ecosystems = new EcosystemRegistry(
			ecosystems ?? [
				new PnpmEcosystem(processes, new SafeJson()), new PipEcosystem(processes),
				new CargoEcosystem(processes), new MavenEcosystem(processes, new Html()),
			],
			new ExerciseLanguages(new LanguageCatalog(LANGUAGE_TABLES)),
		);
		this.cache = new LibCache(this.ecosystems, new WarmProbe(new SafeJson()));
	}

	/**
	 * @param id - A registry.
	 * @param specs - A set of its specs.
	 * @returns The folder of the set, as every cache names it.
	 * @example
	 * LibraryRig.folder('pnpm', ['react']);
	 */
	static folder(id: LibEcosystem, specs: readonly string[]): string {
		return new LibraryRig().cache.folder(id, specs);
	}
}
