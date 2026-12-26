import * as vscode from 'vscode';
import type { FileEntry, FileStore } from './file-store.js';

/**
 * `FileStore` over the file system of VS Code.
 *
 * Pattern: Adapter
 *
 * @example
 * const files: FileStore = new VsFileStore(vscode.workspace.fs);
 */
export class VsFileStore implements FileStore {
	/**
	 * Takes the part of VS Code it calls.
	 *
	 * @param fs - Reads and writes the disk.
	 * @example
	 * new VsFileStore(vscode.workspace.fs);
	 */
	constructor(
		private readonly fs: Pick<vscode.FileSystem, 'readFile' | 'writeFile' | 'createDirectory' | 'readDirectory' | 'delete'>,
	) {}

	/** @inheritdoc */
	async read(file: string): Promise<string> {
		return new TextDecoder().decode(await this.fs.readFile(vscode.Uri.file(file)));
	}

	/** @inheritdoc */
	async write(file: string, text: string): Promise<void> {
		await this.fs.writeFile(vscode.Uri.file(file), new TextEncoder().encode(text));
	}

	/** @inheritdoc */
	async createFolder(folder: string): Promise<void> {
		await this.fs.createDirectory(vscode.Uri.file(folder));
	}

	/** @inheritdoc */
	async list(folder: string): Promise<readonly FileEntry[]> {
		const entries = await this.fs.readDirectory(vscode.Uri.file(folder));
		return entries.map(([name, type]) => ({ name, kind: this.kindOf(type) }));
	}

	/** @inheritdoc */
	async delete(path: string): Promise<void> {
		await this.fs.delete(vscode.Uri.file(path), { recursive: true, useTrash: false });
	}

	/**
	 * Reads the kind of an entry. A link carries the bit of its target next to its own.
	 *
	 * @param type - The bits VS Code gives.
	 * @returns The kind; `other` for a link that leads nowhere.
	 * @example
	 * this.kindOf(vscode.FileType.SymbolicLink | vscode.FileType.Directory); // 'linked-folder'
	 */
	private kindOf(type: vscode.FileType): FileEntry['kind'] {
		const isLink = (type & vscode.FileType.SymbolicLink) !== 0;
		if ((type & vscode.FileType.Directory) !== 0) { return isLink ? 'linked-folder' : 'folder'; }
		if ((type & vscode.FileType.File) !== 0) { return isLink ? 'linked-file' : 'file'; }
		return 'other';
	}
}
