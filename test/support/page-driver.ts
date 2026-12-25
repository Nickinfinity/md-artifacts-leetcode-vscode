import * as vscode from 'vscode';
import { LoadedExtension } from './loaded-extension.js';

/** What a page shows for one element. Pattern: DTO */
export interface ElementState {
	readonly html: string;
	readonly value: string | undefined;
	readonly checked: boolean | undefined;
	readonly visible: boolean;
}

/** What a page shows as a whole. Pattern: DTO */
export interface PageState {
	readonly phase: string | undefined;
	readonly scrollY: number;
}

/** One order to the page script. Pattern: DTO */
interface DriverOrder {
	readonly act: 'read' | 'click' | 'type' | 'scroll' | 'state';
	readonly selector?: string;
	readonly value?: string;
	readonly y?: number;
}

/** The answer to one order. Pattern: DTO */
interface DriverReply {
	readonly id: number;
	readonly missing: boolean;
	readonly element?: ElementState;
	readonly state: PageState;
}

/** Everything the page sends: the driver's own messages, and the page's, wrapped. Pattern: DTO */
interface DriverMessage {
	readonly ready?: true;
	readonly page?: unknown;
	readonly reply?: DriverReply;
}

/** Runs in the page, before its own scripts. */
const PAGE_SCRIPT = `(function () {
	const real = acquireVsCodeApi();
	window.acquireVsCodeApi = () => ({ ...real, postMessage: message => real.postMessage({ page: message }) });
	const frame = run => requestAnimationFrame(() => requestAnimationFrame(run));
	window.addEventListener('message', event => {
		const order = event.data && event.data.driverOrder;
		if (!order) { return; }
		event.stopImmediatePropagation();
		const element = order.selector ? document.querySelector(order.selector) : null;
		const reply = () => real.postMessage({ reply: {
			id: order.id,
			missing: Boolean(order.selector) && !element,
			element: element ? {
				html: element.outerHTML, value: element.value, checked: element.checked,
				visible: element.checkVisibility({ checkVisibilityCSS: true }),
			} : undefined,
			state: { phase: document.body.dataset.phase, scrollY: window.scrollY },
		} });
		if (element && order.act === 'click') { element.click(); }
		if (element && order.act === 'type') {
			element.value = order.value;
			element.dispatchEvent(new Event('change', { bubbles: true }));
		}
		if (order.act === 'scroll') { window.scrollTo(0, order.y); }
		if (order.act === 'state') { frame(reply); } else { reply(); }
	});
	window.addEventListener('load', () => real.postMessage({ ready: true }));
})();`;

/**
 * Loads the HTML of a page into a real panel and uses it like a person: click, type, read.
 * It needs the real `createWebviewPanel`, so stop an `ExtensionRig` before opening one.
 *
 * Pattern: Adapter (a webview page as an object)
 *
 * @example
 * const page = await PageDriver.open(html);
 * await page.click('#solve-btn');
 * assert.deepStrictEqual(page.posted, [{ command: 'solveIt' }]);
 */
export class PageDriver {
	private readonly messages: unknown[] = [];
	private readonly waiting = new Map<number, (reply: DriverReply) => void>();
	private lastId = 0;
	private onReady: () => void = () => undefined;

	/** Messages the page posted, in order. */
	readonly posted: readonly unknown[] = this.messages;

	private constructor(private readonly panel: vscode.WebviewPanel) {
		panel.webview.onDidReceiveMessage((message: DriverMessage) => this.receive(message));
	}

	/**
	 * Opens a panel with the page.
	 *
	 * @param html - The whole document.
	 * @returns The driver, once the page is ready.
	 *
	 * @example
	 * const page = await PageDriver.open(renderLeetCodeEmptyStateHtml([], 'csp'));
	 */
	static async open(html: string): Promise<PageDriver> {
		await LoadedExtension.ready();
		const panel = vscode.window.createWebviewPanel('page-driver', 'page', vscode.ViewColumn.One, { enableScripts: true });
		const driver = new PageDriver(panel);
		await driver.load(html);
		return driver;
	}

	/**
	 * Puts another page into the same panel, as the extension does.
	 *
	 * @param html - The whole document.
	 * @returns When the page is ready.
	 *
	 * @example
	 * await page.load(runningHtml);
	 */
	async load(html: string): Promise<void> {
		if (!html.includes('</head>')) { throw new Error('The page has no </head>'); }
		const nonce = /'nonce-([^']+)'/.exec(html)?.[1];
		const attribute = nonce === undefined ? '' : ` nonce="${nonce}"`;
		const ready = new Promise<void>(resolve => { this.onReady = resolve; });
		this.panel.webview.html = html.replace('</head>', () => `<script${attribute}>${PAGE_SCRIPT}</script></head>`);
		await ready;
	}

	/**
	 * Clicks an element.
	 *
	 * @param selector - CSS selector; a missing element rejects.
	 * @returns After everything the page posted for this click has arrived.
	 *
	 * @example
	 * await page.click('#back-btn');
	 */
	async click(selector: string): Promise<void> {
		await this.order({ act: 'click', selector });
	}

	/**
	 * Sets the value of a field and fires `change`.
	 *
	 * @param selector - CSS selector; a missing element rejects.
	 * @param value    - The new value.
	 * @returns After everything the page posted for this change has arrived.
	 *
	 * @example
	 * await page.type('#language', 'python');
	 */
	async type(selector: string, value: string): Promise<void> {
		await this.order({ act: 'type', selector, value });
	}

	/**
	 * Sends the page a message, as the extension does.
	 *
	 * @param message - The message.
	 * @returns After the page has handled it.
	 *
	 * @example
	 * await page.post({ command: 'viewState', phase: 'running' });
	 */
	async post(message: unknown): Promise<void> {
		await this.panel.webview.postMessage(message);
		await this.order({ act: 'read' });
	}

	/**
	 * Reads an element.
	 *
	 * @param selector - CSS selector; a missing element rejects.
	 * @returns Its HTML, value, checked state and visibility.
	 *
	 * @example
	 * (await page.element('#results')).html;
	 */
	async element(selector: string): Promise<ElementState> {
		const { element } = await this.order({ act: 'read', selector });
		if (!element) { throw new Error(`No element ${selector}`); }
		return element;
	}

	/**
	 * Reads the page, two animation frames later: a page that scrolls itself has done so by then.
	 *
	 * @returns The phase and the scroll offset.
	 *
	 * @example
	 * (await page.state()).scrollY;
	 */
	async state(): Promise<PageState> {
		return (await this.order({ act: 'state' })).state;
	}

	/**
	 * Scrolls the page.
	 *
	 * @param y - Offset from the top in pixels.
	 * @returns After the page has scrolled.
	 *
	 * @example
	 * await page.scrollTo(1500);
	 */
	async scrollTo(y: number): Promise<void> {
		await this.order({ act: 'scroll', y });
	}

	/**
	 * Closes the panel.
	 *
	 * @returns Nothing.
	 *
	 * @example
	 * page.close();
	 */
	close(): void {
		this.panel.dispose();
	}

	/** Sorts a message of the page: ready, an answer to an order, or one of the page's own. */
	private receive(message: DriverMessage): void {
		if (message.ready) { this.onReady(); return; }
		if (!message.reply) { this.messages.push(message.page); return; }
		this.waiting.get(message.reply.id)?.(message.reply);
		this.waiting.delete(message.reply.id);
	}

	/** Sends one order and waits for its answer. */
	private async order(order: DriverOrder): Promise<DriverReply> {
		const id = ++this.lastId;
		const answer = new Promise<DriverReply>(resolve => { this.waiting.set(id, resolve); });
		await this.panel.webview.postMessage({ driverOrder: { id, ...order } });
		const reply = await answer;
		if (reply.missing) { throw new Error(`No element ${order.selector}`); }
		return reply;
	}
}
