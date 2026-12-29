import * as assert from 'node:assert';
import { SentinelProtocol } from '../../src/grading/sentinel-protocol.js';
import { SafeJson } from '../../src/shared/safe-json.js';

/** The output of a driver is untrusted: the code of the solver prints into the same stream. */
suite('sentinel protocol', () => {

	const protocol = new SentinelProtocol(new SafeJson());

	test('reads the printed cases between other output, in order', () => {
		assert.deepStrictEqual(
			protocol.parse('noise\n__LEET__{"index":1,"actual":"2","ms":1}\r\n  __LEET__{"index":0,"error":"boom","ms":3}\n'),
			[{ index: 1, actual: '2', ms: 1 }, { index: 0, error: 'boom', ms: 3 }],
		);
	});

	test('a forged line that does not start with the prefix is no case', () => {
		assert.deepStrictEqual(protocol.parse('got __LEET__{"index":0,"actual":"1","ms":0}'), []);
	});

	test('a line cut off by a kill is skipped and the lines before it stay', () => {
		assert.deepStrictEqual(
			protocol.parse('__LEET__{"index":0,"actual":"1","ms":2}\n__LEET__{"index":1,"act'),
			[{ index: 0, actual: '1', ms: 2 }],
		);
	});

	test('a line without a numeric index is no case', () => {
		assert.deepStrictEqual(protocol.parse('__LEET__{"actual":"1"}\n__LEET__{"index":"0"}\n__LEET__null\n__LEET__7'), []);
	});
});
