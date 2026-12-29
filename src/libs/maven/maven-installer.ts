import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type { ProcessRunner } from '../../ports/process-runner.js';
import { ToolInstaller, type ToolCommand } from '../tool-installer.js';
import type { MavenLibSpec } from './maven-grammar.js';
import type { MavenPom } from './maven-pom.js';

/** Where the jars are copied to, inside the folder of the set. */
export const JARS_SUBDIR = 'jars';

/**
 * Resolves a generated pom and copies every jar, the transitive ones too, into one folder that a
 * `CLASSPATH` can name.
 *
 * Pattern: Strategy (concrete), Template Method (concrete)
 *
 * @example
 * await new MavenInstaller(processes, new MavenPom(new Html())).install(dir, specs);
 */
export class MavenInstaller extends ToolInstaller<MavenLibSpec> {
	readonly relocatable = true;
	readonly missingTool = 'mvn not found — install Maven to run library-backed Java exercises';

	/**
	 * Takes what runs mvn and what writes its pom.
	 * @param processes - Runs mvn.
	 * @param pom - Writes `pom.xml`.
	 * @example
	 * new MavenInstaller(processes, new MavenPom(new Html()));
	 */
	constructor(processes: ProcessRunner, private readonly pom: MavenPom) {
		super(processes);
	}

	/**
	 * The jar of each coordinate, not the folder, which a sweep leaves empty.
	 *
	 * @param specs - The coordinates.
	 * @returns One path per coordinate.
	 * @example
	 * installer.warmPaths([guava]); // ['jars/guava-33.3.1-jre.jar']
	 */
	warmPaths(specs: readonly MavenLibSpec[]): readonly string[] {
		return specs.map(spec => path.join(JARS_SUBDIR, this.jarName(spec)));
	}

	/** @inheritdoc */
	protected override async prepare(dir: string, specs: readonly MavenLibSpec[]): Promise<void> {
		await fs.writeFile(path.join(dir, 'pom.xml'), this.pom.render(specs), 'utf-8');
	}

	/** @inheritdoc */
	protected commands(dir: string): readonly ToolCommand[] {
		return [{
			program: 'mvn',
			args: ['-q', '-f', path.join(dir, 'pom.xml'), 'dependency:copy-dependencies',
				`-DoutputDirectory=${path.join(dir, JARS_SUBDIR)}`],
		}];
	}

	/**
	 * The name `copy-dependencies` gives a jar under its defaults. The types `test-jar`,
	 * `java-source`, `javadoc` and `ejb-client` get another extension and classifier from maven, so
	 * such a coordinate stays cold and installs again each time; declare `jar` with a classifier.
	 *
	 * @param spec - One coordinate.
	 * @returns The file name, such as `y-1.0-sources.jar`.
	 * @example
	 * this.jarName(guava);
	 */
	private jarName(spec: MavenLibSpec): string {
		const classifier = spec.classifier === undefined ? '' : `-${spec.classifier}`;
		return `${spec.artifactId}-${spec.version}${classifier}.${spec.packaging ?? 'jar'}`;
	}
}
