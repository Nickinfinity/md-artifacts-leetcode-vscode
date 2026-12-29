import type { Html } from 'md-artifacts-client-lib-ts/html';
import type { MavenLibSpec } from './maven-grammar.js';

/** Coordinates of the generated project itself. */
const SELF = { groupId: 'dev.mdartifacts', artifactId: 'leet-libenv', version: '0.0.0' };

/**
 * Writes a `pom.xml` that declares exactly the given dependencies. It never holds a `<repositories>`,
 * so no note can add a place to fetch from. Values are escaped although the grammar admits nothing to
 * escape, so the file stays safe if the grammar ever changes.
 *
 * Pattern: Builder
 *
 * @example
 * new MavenPom(new Html()).render(specs);
 */
export class MavenPom {
	/**
	 * Takes the escaper of the values.
	 * @param html - Escapes the values; XML takes the same five characters.
	 * @example
	 * new MavenPom(new Html());
	 */
	constructor(private readonly html: Html) {}

	/**
	 * Gives the text of the pom.
	 * @param specs - The coordinates, in the order of the note.
	 * @returns The text of the file.
	 * @example
	 * pom.render([guava]);
	 */
	render(specs: readonly MavenLibSpec[]): string {
		return [
			'<?xml version="1.0" encoding="UTF-8"?>',
			'<project xmlns="http://maven.apache.org/POM/4.0.0">',
			'\t<modelVersion>4.0.0</modelVersion>',
			`\t<groupId>${SELF.groupId}</groupId>`,
			`\t<artifactId>${SELF.artifactId}</artifactId>`,
			`\t<version>${SELF.version}</version>`,
			'\t<dependencies>',
			specs.map(spec => this.dependency(spec)).join('\n'),
			'\t</dependencies>',
			'</project>',
			'',
		].join('\n');
	}

	/**
	 * Gives the element of one coordinate.
	 * @param spec - One coordinate.
	 * @returns Its `<dependency>` element.
	 * @example
	 * this.dependency(guava);
	 */
	private dependency(spec: MavenLibSpec): string {
		const rows = [
			['groupId', spec.groupId],
			['artifactId', spec.artifactId],
			['version', spec.version],
			...(spec.packaging === undefined ? [] : [['type', spec.packaging]]),
			...(spec.classifier === undefined ? [] : [['classifier', spec.classifier]]),
		];
		const body = rows.map(([tag, value]) => `\t\t\t<${tag}>${this.html.escape(value)}</${tag}>`).join('\n');
		return `\t\t<dependency>\n${body}\n\t\t</dependency>`;
	}
}
