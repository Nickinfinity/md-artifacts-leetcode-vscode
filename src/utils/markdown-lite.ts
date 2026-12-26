import { Html } from 'md-artifacts-client-lib-ts/html';
import { MarkdownView } from '../screens/parts/markdown-view.js';

/**
 * `MarkdownView.render` for the callers that still take a function.
 *
 * @param src - Raw Markdown text, untrusted.
 * @returns HTML safe to interpolate into the webview.
 *
 * @example
 * renderMarkdownLite('use `npm ci`'); // → '<p>use <code>npm ci</code></p>'
 */
export function renderMarkdownLite(src: string): string { return new MarkdownView(new Html()).render(src); }
