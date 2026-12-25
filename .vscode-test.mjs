import { defineConfig } from '@vscode/test-cli';

export default defineConfig({
	files: 'dist/test/host/**/*.test.js',
	launchArgs: [
		// The repo path is too long for the IPC socket of macOS (103 characters), so the profile lives in /tmp.
		'--user-data-dir=/tmp/mdl-vsct',
		// Behind another window Chromium stops drawing, and every wait for an animation frame would hang.
		'--disable-backgrounding-occluded-windows',
		'--disable-renderer-backgrounding',
	],
	env: { MDA_CONFIG_DIR: '/tmp/mdl-vsct-cfg' },
	mocha: { ui: 'tdd', timeout: 20000 },
});
