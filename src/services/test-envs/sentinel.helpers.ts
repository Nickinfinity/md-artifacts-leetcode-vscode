import { SentinelProtocol, type CaseOutcome } from '../../grading/sentinel-protocol.js';
import { SafeJson } from '../../shared/safe-json.js';

const protocol = new SentinelProtocol(new SafeJson());

/**
 * `SentinelProtocol.parse` for the callers that still take a function.
 *
 * @param stdout - Output of a driver.
 * @returns The outcomes.
 *
 * @example
 * parseSentinelLines('__LEET__{"index":0,"actual":"1","ms":2}');
 */
export function parseSentinelLines(stdout: string): CaseOutcome[] { return protocol.parse(stdout); }
