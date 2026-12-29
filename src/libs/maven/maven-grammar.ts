import { BoundedGrammar } from '../bounded-grammar.js';
import type { LibSpecParse, ParsedLibSpec } from '../lib-spec-grammar.js';

const MAVEN_SEGMENT_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

/**
 * Versions that mean the newest of today, so one folder key would hold different jars on two days.
 */
const FLOATING: readonly string[] = ['LATEST', 'RELEASE'];

/**
 * A maven coordinate: `groupId:artifactId:version[:packaging[:classifier]]`.
 *
 * Pattern: DTO
 *
 * @example
 * const guava: MavenLibSpec = { ecosystem: 'maven', groupId: 'com.google.guava', artifactId: 'guava', version: '33.3.1-jre' };
 */
export interface MavenLibSpec extends ParsedLibSpec {
	readonly ecosystem: 'maven';
	readonly groupId: string;
	readonly artifactId: string;
	readonly version: string;
	readonly packaging?: string;
	readonly classifier?: string;
}

/**
 * The coordinates that maven may install. Every segment is a plain identifier, which keeps `<`, `>`,
 * `&`, quotes and repository URLs out of the `pom.xml`.
 *
 * Pattern: Specification (concrete), Template Method (concrete)
 *
 * @example
 * new MavenGrammar().parse('com.google.guava:guava:33.3.1-jre');
 */
export class MavenGrammar extends BoundedGrammar<MavenLibSpec> {
	/** @inheritdoc */
	protected fields(raw: string): LibSpecParse<MavenLibSpec> {
		const parts = raw.split(':');
		if (parts.length < 3 || parts.length > 5) {
			return this.refuse(raw, 'is not a groupId:artifactId:version coordinate');
		}
		if (parts.some(part => !MAVEN_SEGMENT_RE.test(part))) {
			return this.refuse(raw, 'has a coordinate segment that is not a plain identifier');
		}

		const [groupId, artifactId, version, packaging, classifier] = parts;
		if (FLOATING.includes(version)) {
			return this.refuse(raw, 'pins no version — LATEST and RELEASE are not reproducible');
		}

		return { ok: true, spec: {
			ecosystem: 'maven', groupId, artifactId, version,
			...(packaging === undefined ? {} : { packaging }),
			...(classifier === undefined ? {} : { classifier }),
		} };
	}
}
