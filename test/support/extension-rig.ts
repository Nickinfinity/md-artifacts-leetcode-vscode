import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { activate, deactivate } from '../../src/extension.js';
import { EditorDriver } from './editor-driver.js';
import { LoadedExtension } from './loaded-extension.js';

/** A message to a page. Pattern: DTO */
export interface PageMessage {
	readonly command: string;
	readonly [key: string]: unknown;
}

/** What the person sees of the sidebar and the notices, in order. Pattern: DTO */
export type RigEvent =
	| { readonly kind: 'html'; readonly html: string }
	| { readonly kind: 'post'; readonly message: PageMessage }
	| {
		readonly kind: 'notice'; readonly level: 'information' | 'warning' | 'error';
		readonly text: string; readonly modal: boolean; readonly buttons: readonly string[];
	};

/** One call of `showQuickPick`. Pattern: DTO */
export interface RigPick {
	readonly items: readonly vscode.QuickPickItem[];
	readonly options: vscode.QuickPickOptions;
}

/** One status bar entry. Pattern: DTO */
export interface RigStatusBar {
	readonly alignment: vscode.StatusBarAlignment;
	readonly priority: number | undefined;
	readonly item: vscode.StatusBarItem;
	readonly disposed: boolean;
}

/** One panel the extension opened. Pattern: Test Double (role interface) */
export interface RigPanel {
	readonly viewType: string;
	readonly title: string;
	readonly column: vscode.ViewColumn;
	readonly options: vscode.WebviewPanelOptions & vscode.WebviewOptions;
	readonly html: string;
	readonly posted: readonly PageMessage[];
	/** Sends the extension a message, as the page does. */
	send(message: unknown): Promise<void>;
	/** Tells the extension that the panel became visible again. */
	showAgain(): void;
}

/** Options of `registerWebviewViewProvider`. Pattern: DTO */
type ViewOptions = { readonly webviewOptions?: { readonly retainContextWhenHidden?: boolean } };
/** Chooses a row of a picker, or nothing for Escape. */
type PickAnswer = (items: readonly vscode.QuickPickItem[]) => vscode.QuickPickItem | undefined;
/** The extension's handler for messages of a page. */
type PageListener = (message: unknown) => unknown;
/** Where a fake webview reports what the extension does with it. */
interface WebviewHooks {
	html(html: string): void;
	post(message: PageMessage): void;
	listen(listener: PageListener): void;
}

const WAIT_MS = 10_000;
const POLL_MS = 25;

/**
 * Runs the extension of this build inside VS Code with its prompts, panels and sidebar replaced, and
 * records what a person would see. It imports only `activate` and `deactivate`, so it outlives any
 * change behind them. Answers are queued, one per prompt; without one, a prompt gets `undefined`.
 *
 * Pattern: Facade
 *
 * @example
 * const rig = await ExtensionRig.start({ vaultPath: vault });
 * await rig.run('md-leetcode.settings');
 * assert.strictEqual(rig.panels.length, 1);
 * await rig.stop();
 */
export class ExtensionRig {
	private readonly stored: Map<string, unknown>;
	private readonly keys = new Map<string, unknown>();
	private readonly log: RigEvent[] = [];
	private readonly shownPicks: RigPick[] = [];
	private readonly shownFolders: vscode.OpenDialogOptions[] = [];
	private readonly shownBars: RigStatusBar[] = [];
	private readonly shownPanels: RigPanel[] = [];
	private readonly commands = new Map<string, () => unknown>();
	private readonly subscriptions: vscode.Disposable[] = [];
	private readonly restorers: (() => void)[] = [];
	private readonly pickAnswers: PickAnswer[] = [];
	private readonly noticeAnswers: string[] = [];
	private readonly folderAnswers: string[] = [];
	private provider: vscode.WebviewViewProvider | undefined;
	private registeredOptions: ViewOptions | undefined;
	private sidebar: vscode.Webview | undefined;
	private sidebarListener: PageListener | undefined;
	private sidebarDisposed: () => void = () => undefined;

	/** `globalStorageUri` of the extension; attempts are written below it. */
	readonly storageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mdl-rig-'));
	/** `globalState` of the extension. */
	readonly state: ReadonlyMap<string, unknown>;
	/** Keys set through `setContext`. */
	readonly contextKeys: ReadonlyMap<string, unknown> = this.keys;
	/** Sidebar pages, messages to the sidebar and notices, in order. */
	readonly events: readonly RigEvent[] = this.log;
	/** Every picker shown. */
	readonly picks: readonly RigPick[] = this.shownPicks;
	/** Every folder dialog shown. */
	readonly folderRequests: readonly vscode.OpenDialogOptions[] = this.shownFolders;
	/** Every status bar entry made. */
	readonly statusBars: readonly RigStatusBar[] = this.shownBars;
	/** Every panel opened. */
	readonly panels: readonly RigPanel[] = this.shownPanels;

	private constructor(private readonly root: vscode.Uri, state: Readonly<Record<string, unknown>>) {
		this.stored = new Map(Object.entries(state));
		this.state = this.stored;
	}

	/**
	 * Replaces the prompts of VS Code and activates the extension of this build.
	 *
	 * @param state - What `globalState` holds before the start.
	 * @returns The running rig. Call `stop` in `teardown`.
	 *
	 * @example
	 * rig = await ExtensionRig.start({ vaultPath: '/tmp/vault' });
	 */
	static async start(state: Readonly<Record<string, unknown>> = {}): Promise<ExtensionRig> {
		// The loaded copy must not start into the replaced functions.
		const loaded = await LoadedExtension.ready();
		const rig = new ExtensionRig(loaded.extensionUri, state);
		try {
			rig.replaceCommands();
			rig.replaceWindows();
			rig.replacePrompts();
			await activate(rig.context());
		} catch (error) {
			await rig.stop();
			throw error;
		}
		return rig;
	}

	/** Options the extension gave when it registered the sidebar. */
	get viewOptions(): ViewOptions | undefined { return this.registeredOptions; }

	/** Options the extension set on the sidebar's webview. */
	get sidebarOptions(): vscode.WebviewOptions | undefined { return this.sidebar?.options; }

	/**
	 * Lists the notices shown so far.
	 *
	 * @returns Each as `level: text`.
	 *
	 * @example
	 * rig.notices(); // → ['warning: No folder selected.']
	 */
	notices(): string[] {
		return this.log.flatMap(event => event.kind === 'notice' ? [`${event.level}: ${event.text}`] : []);
	}

	/**
	 * Runs a command of the extension.
	 *
	 * @param command - Its id.
	 * @returns When the command's own promise is done; `md-leetcode.open` returns before its picker is.
	 *
	 * @example
	 * await rig.run('md-leetcode.endChallenge');
	 */
	async run(command: string): Promise<void> {
		const handler = this.commands.get(command);
		if (!handler) { throw new Error(`The extension registered no command ${command}`); }
		await handler();
	}

	/**
	 * Shows the sidebar. A second call disposes the first one and resolves a new one.
	 *
	 * @returns Nothing.
	 *
	 * @example
	 * rig.openSidebar();
	 */
	openSidebar(): void {
		if (!this.provider) { throw new Error('The extension registered no sidebar'); }
		this.sidebarDisposed();
		this.sidebar = this.fakeWebview({
			html: html => { this.log.push({ kind: 'html', html }); },
			post: message => this.logPost(message),
			listen: listener => { this.sidebarListener = listener; },
		});
		const view: vscode.WebviewView = {
			viewType: 'md-leetcode.view',
			webview: this.sidebar,
			visible: true,
			show: () => undefined,
			onDidChangeVisibility: () => new vscode.Disposable(() => undefined),
			onDidDispose: (listener: () => unknown) => {
				this.sidebarDisposed = () => { listener(); };
				return new vscode.Disposable(() => undefined);
			},
		};
		void this.provider.resolveWebviewView(view, { state: undefined }, new vscode.CancellationTokenSource().token);
	}

	/**
	 * Sends the extension a message from the sidebar page. Nobody awaits it: follow with `until`.
	 *
	 * @param message - The message.
	 * @returns Nothing.
	 *
	 * @example
	 * rig.send({ command: 'runTests', language: 'javascript' });
	 */
	send(message: unknown): void {
		if (!this.sidebarListener) { throw new Error('The sidebar is not open'); }
		this.sidebarListener(message);
	}

	/**
	 * Queues the answer to the next picker.
	 *
	 * @param choose - Gets the rows, returns one of them, or `undefined` for Escape.
	 * @returns Nothing.
	 *
	 * @example
	 * rig.answerPick(rows => rows.find(row => row.label.includes('Two Sum')));
	 */
	answerPick(choose: PickAnswer): void { this.pickAnswers.push(choose); }

	/**
	 * Queues the button for the next notice that has buttons.
	 *
	 * @param button - Its text.
	 * @returns Nothing.
	 *
	 * @example
	 * rig.answerNotice('Discard');
	 */
	answerNotice(button: string): void { this.noticeAnswers.push(button); }

	/**
	 * Queues the folder for the next folder dialog.
	 *
	 * @param folder - Its absolute path.
	 * @returns Nothing.
	 *
	 * @example
	 * rig.answerFolder(vault);
	 */
	answerFolder(folder: string): void { this.folderAnswers.push(folder); }

	/**
	 * Waits for a condition.
	 *
	 * @param what  - Its name, for the message on a timeout.
	 * @param holds - The condition.
	 * @returns When it holds; it rejects after ten seconds with the last events.
	 *
	 * @example
	 * await rig.until('the clock', () => rig.statusBars.length === 1);
	 */
	async until(what: string, holds: () => boolean): Promise<void> {
		const end = Date.now() + WAIT_MS;
		while (!holds()) {
			if (Date.now() > end) {
				const events = this.log.slice(-10).map(event => event.kind === 'html' ? 'html' : event);
				throw new Error(`Waited too long for ${what}. Last events: ${JSON.stringify(events)}`);
			}
			await new Promise(resolve => { setTimeout(resolve, POLL_MS); });
		}
	}

	/**
	 * Ends the extension, closes the editors without saving, puts every replaced function back and removes the storage.
	 *
	 * @returns When all of it is done.
	 *
	 * @example
	 * teardown(() => rig.stop());
	 */
	async stop(): Promise<void> {
		try {
			await deactivate();
			for (const subscription of this.subscriptions) { subscription.dispose(); }
			await EditorDriver.closeAll();
		} finally {
			for (const restore of this.restorers.splice(0).reverse()) { restore(); }
			fs.rmSync(this.storageDir, { recursive: true, force: true });
		}
	}

	/** The parts of the extension context that the extension uses. */
	private context(): vscode.ExtensionContext {
		const context = {
			subscriptions: this.subscriptions,
			extensionUri: this.root,
			globalStorageUri: vscode.Uri.file(this.storageDir),
			globalState: {
				keys: () => [...this.stored.keys()],
				setKeysForSync: () => undefined,
				get: <T>(key: string, fallback?: T) => (this.stored.has(key) ? this.stored.get(key) : fallback) as T,
				update: async (key: string, value: unknown) => { this.stored.set(key, value); },
			},
		} satisfies Pick<vscode.ExtensionContext, 'subscriptions' | 'extensionUri' | 'globalStorageUri' | 'globalState'>;
		return context as unknown as vscode.ExtensionContext;
	}

	/** Keeps the extension's commands here, records `setContext`, and passes every other id on. */
	private replaceCommands(): void {
		const execute = vscode.commands.executeCommand;
		this.replace(vscode.commands, 'registerCommand', (id: string, handler: () => unknown) => {
			this.commands.set(id, handler);
			return new vscode.Disposable(() => { this.commands.delete(id); });
		});
		this.replace(vscode.commands, 'executeCommand', async (id: string, ...args: unknown[]) => {
			if (id === 'setContext') { this.keys.set(String(args[0]), args[1]); return undefined; }
			const own = this.commands.get(id);
			return own ? own() : execute(id, ...args);
		});
	}

	/** Replaces the sidebar, the panels and the status bar. */
	private replaceWindows(): void {
		const createBar = vscode.window.createStatusBarItem;
		this.replace(vscode.window, 'registerWebviewViewProvider',
			(_id: string, provider: vscode.WebviewViewProvider, options?: ViewOptions) => {
				this.provider = provider;
				this.registeredOptions = options;
				return new vscode.Disposable(() => undefined);
			});
		this.replace(vscode.window, 'createWebviewPanel',
			(viewType: string, title: string, column: vscode.ViewColumn, options: RigPanel['options']) =>
				this.fakePanel(viewType, title, column, options));
		this.replace(vscode.window, 'createStatusBarItem', (alignment: vscode.StatusBarAlignment, priority?: number) => {
			const item = createBar(alignment, priority);
			const bar = { alignment, priority, item, disposed: false };
			const dispose = item.dispose.bind(item);
			item.dispose = () => { bar.disposed = true; dispose(); };
			this.shownBars.push(bar);
			return item;
		});
	}

	/** Replaces the picker, the folder dialog and the three kinds of notice. */
	private replacePrompts(): void {
		this.replace(vscode.window, 'showQuickPick',
			async (items: readonly vscode.QuickPickItem[], options: vscode.QuickPickOptions) => {
				this.shownPicks.push({ items, options });
				return this.pickAnswers.shift()?.(items);
			});
		this.replace(vscode.window, 'showOpenDialog', async (options: vscode.OpenDialogOptions) => {
			this.shownFolders.push(options);
			const folder = this.folderAnswers.shift();
			return folder === undefined ? undefined : [vscode.Uri.file(folder)];
		});
		this.replaceNotice('showInformationMessage', 'information');
		this.replaceNotice('showWarningMessage', 'warning');
		this.replaceNotice('showErrorMessage', 'error');
	}

	/** Replaces one `show…Message` function. */
	private replaceNotice(name: string, level: 'information' | 'warning' | 'error'): void {
		this.replace(vscode.window, name, async (text: string, ...rest: unknown[]) => {
			const modal = rest.some(item => typeof item === 'object' && item !== null && 'modal' in item && item.modal === true);
			const buttons = rest.filter(item => typeof item === 'string');
			this.log.push({ kind: 'notice', level, text, modal, buttons });
			return buttons.length > 0 ? this.noticeAnswers.shift() : undefined;
		});
	}

	/** Puts `value` in the place of a function of VS Code until `stop`. */
	private replace(target: object, name: string, value: unknown): void {
		const before = Object.getOwnPropertyDescriptor(target, name);
		Object.defineProperty(target, name, { value, configurable: true, writable: true, enumerable: true });
		this.restorers.push(() => {
			if (before) { Object.defineProperty(target, name, before); } else { Reflect.deleteProperty(target, name); }
		});
	}

	/** Stores a message to the sidebar; ticks in a row count as one. */
	private logPost(message: PageMessage): void {
		const last = this.log.at(-1);
		if (message.command === 'tick' && last?.kind === 'post' && last.message.command === 'tick') { return; }
		this.log.push({ kind: 'post', message });
	}

	/** Makes a panel that exists only here, and records it. */
	private fakePanel(viewType: string, title: string, column: vscode.ViewColumn, options: RigPanel['options']): object {
		const posted: PageMessage[] = [];
		let listener: PageListener | undefined;
		let onVisible: ((event: unknown) => unknown) | undefined;
		const webview = this.fakeWebview({
			html: () => undefined,
			post: message => { posted.push(message); },
			listen: added => { listener = added; },
		});
		const panel = {
			webview,
			visible: true,
			reveal: () => undefined,
			dispose: () => undefined,
			onDidDispose: () => new vscode.Disposable(() => undefined),
			onDidChangeViewState: (added: (event: unknown) => unknown) => {
				onVisible = added;
				return new vscode.Disposable(() => undefined);
			},
		};
		this.shownPanels.push({
			viewType, title, column, options, posted,
			get html() { return webview.html; },
			send: async message => { await listener?.(message); },
			showAgain: () => { onVisible?.({ webviewPanel: panel }); },
		});
		return panel;
	}

	/** Makes a webview without a page. Its addresses name no folder of this machine. */
	private fakeWebview(hooks: WebviewHooks): vscode.Webview {
		const root = this.root.fsPath;
		let html = '';
		return {
			options: {},
			cspSource: 'csp-source',
			get html() { return html; },
			set html(value: string) { html = value; hooks.html(value); },
			asWebviewUri: uri => vscode.Uri.from({ scheme: 'webview', path: `/${path.relative(root, uri.fsPath)}` }),
			onDidReceiveMessage: (listener: PageListener) => {
				hooks.listen(listener);
				return new vscode.Disposable(() => undefined);
			},
			postMessage: async (message: PageMessage) => { hooks.post(message); return true; },
		};
	}
}
