import { LANGUAGE_TABLES, LanguageCatalog } from 'md-artifacts-client-lib-ts/core';
import { Html } from 'md-artifacts-client-lib-ts/html';
import { ExerciseLanguages } from '../languages/exercise-languages.js';
import { CargoEcosystem } from '../libs/cargo/cargo-ecosystem.js';
import { EcosystemRegistry } from '../libs/ecosystem-registry.js';
import { LibCache } from '../libs/lib-cache.js';
import { LibEnvironment } from '../libs/lib-environment.js';
import { MavenEcosystem } from '../libs/maven/maven-ecosystem.js';
import { PipEcosystem } from '../libs/pip/pip-ecosystem.js';
import { PnpmEcosystem } from '../libs/pnpm/pnpm-ecosystem.js';
import { WarmProbe } from '../libs/warm-probe.js';
import { NodeProcessRunner } from '../process/node-process-runner.js';
import { SafeJson } from '../shared/safe-json.js';

/**
 * The library objects for the code that is still made of functions. A function imports one and calls
 * its method; a class never imports this file, it gets the object in its constructor. It goes when
 * the composition root builds them.
 */
const processes = new NodeProcessRunner();
const json = new SafeJson();

export const ecosystems = new EcosystemRegistry(
	[
		new PnpmEcosystem(processes, json), new PipEcosystem(processes),
		new CargoEcosystem(processes), new MavenEcosystem(processes, new Html()),
	],
	new ExerciseLanguages(new LanguageCatalog(LANGUAGE_TABLES)),
);
export const libCache = new LibCache(ecosystems, new WarmProbe(json));
export const libEnvironment = new LibEnvironment(ecosystems);
