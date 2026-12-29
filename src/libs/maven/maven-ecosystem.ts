import * as path from 'node:path';
import type { Html } from 'md-artifacts-client-lib-ts/html';
import type { ProcessRunner } from '../../ports/process-runner.js';
import type { Ecosystem, LibEnvVars } from '../ecosystem.js';
import { MavenGrammar, type MavenLibSpec } from './maven-grammar.js';
import { JARS_SUBDIR, MavenInstaller } from './maven-installer.js';
import { MavenPom } from './maven-pom.js';

/**
 * The maven registry, which serves Java.
 *
 * Pattern: Abstract Factory (concrete)
 *
 * @example
 * const maven = new MavenEcosystem(new NodeProcessRunner(), new Html());
 */
export class MavenEcosystem implements Ecosystem<MavenLibSpec> {
	readonly id = 'maven';
	readonly grammar = new MavenGrammar();
	readonly installer: MavenInstaller;

	/**
	 * Builds the grammar and the installer.
	 * @param processes - Runs mvn.
	 * @param html - Escapes the values of the pom.
	 * @example
	 * new MavenEcosystem(processes, new Html());
	 */
	constructor(processes: ProcessRunner, html: Html) {
		this.installer = new MavenInstaller(processes, new MavenPom(html));
	}

	/**
	 * The JVM expands the `*` itself. The trailing `.` is needed: a `CLASSPATH` replaces the current
	 * folder, where `Runner.class` lies.
	 *
	 * @param dir - An installed folder.
	 * @returns The variables.
	 * @example
	 * maven.variables('/cache/maven-9f2c');
	 */
	variables(dir: string): LibEnvVars {
		return { env: { CLASSPATH: `${path.join(dir, JARS_SUBDIR, '*')}${path.delimiter}.` } };
	}
}
