/**
 * One entry of a folder. A link has a kind of its own, so that nobody follows a linked folder by mistake.
 *
 * Pattern: DTO
 *
 * @example
 * const entry: FileEntry = { name: 'two-sum.md', kind: 'file' };
 */
export interface FileEntry {
	/** The bare name, untrusted. */
	readonly name: string;
	/** `other` is a link that leads nowhere, or no file and no folder at all. */
	readonly kind: 'file' | 'folder' | 'linked-file' | 'linked-folder' | 'other';
}

/**
 * Reads, writes, lists and deletes files. Every path is absolute. It checks no path: the caller
 * proves right before a write that the path lies where it may write.
 *
 * Pattern: Adapter (target)
 *
 * @example
 * const note = await files.read('/vault/LeetCode/two-sum.md');
 */
export interface FileStore {
	/**
	 * Reads a text file as UTF-8.
	 *
	 * @param file - The file.
	 * @returns Its text, untrusted; rejects when it cannot be read.
	 * @example
	 * await files.read('/vault/LeetCode/two-sum.md');
	 */
	read(file: string): Promise<string>;

	/**
	 * Replaces a text file, or creates it with its folder.
	 *
	 * @param file - The file.
	 * @param text - The whole new text.
	 * @returns Resolves when written; rejects when it cannot be.
	 * @example
	 * await files.write('/attempts/two-sum.py', 'pass\n');
	 */
	write(file: string, text: string): Promise<void>;

	/**
	 * Creates a folder with its parents; one that exists is left as it is.
	 *
	 * @param folder - The folder.
	 * @returns Resolves when it exists.
	 * @example
	 * await files.createFolder('/attempts');
	 */
	createFolder(folder: string): Promise<void>;

	/**
	 * Lists one folder, not the folders in it.
	 *
	 * @param folder - The folder.
	 * @returns Its entries in no particular order; rejects when it cannot be read.
	 * @example
	 * await files.list('/vault/LeetCode');
	 */
	list(folder: string): Promise<readonly FileEntry[]>;

	/**
	 * Deletes a file, or a folder with all it holds, without the trash. A link goes, its target stays.
	 *
	 * @param path - The file or folder.
	 * @returns Resolves when it is gone, also when it was missing; rejects when it cannot be deleted.
	 * @example
	 * await files.delete('/attempts/project_shop_1');
	 */
	delete(path: string): Promise<void>;
}
