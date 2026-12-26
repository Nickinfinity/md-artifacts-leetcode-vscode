import * as fs from 'node:fs';
import * as path from 'node:path';
import * as ts from 'typescript';

/**
 * Names each export that nothing in `src/` or `scripts/` uses, its own file included.
 *
 * Limits: an import that nobody reads counts as a use (`--noUnusedLocals` finds those); a name
 * taken by a script counts for every file; class members are not checked; `const x; export { x }`
 * used only in its own file is named; a default import is not followed; exports that only use each
 * other count as used; scripts count only through `const { … } = await …`.
 *
 * Pattern: Specification (concrete)
 *
 * @example
 * new UnusedExports(root).names(); // → ['src/lib.ts#unused']
 */
export class UnusedExports {
	/**
	 * @param root - The folder that holds `src/` and `scripts/`.
	 *
	 * @example
	 * new UnusedExports('/repo');
	 */
	constructor(private readonly root: string) {}

	/**
	 * Lists the unused exports.
	 *
	 * @returns One `<POSIX path from root>#<export name>` each, sorted.
	 *
	 * @example
	 * rule.names();
	 */
	names(): readonly string[] {
		const files = this.files('src', '.ts');
		const program = ts.createProgram(files, {
			module: ts.ModuleKind.Node16, target: ts.ScriptTarget.ES2022, noLib: true, types: [],
		});
		const checker = program.getTypeChecker();
		const sources = files.map(file => program.getSourceFile(file)).filter(source => source !== undefined);
		const used = new Set(sources.flatMap(source => this.nodes(source).flatMap(node => this.usesOf(node, checker))));
		const inScripts = this.scriptNames();
		return sources.flatMap(source => {
			const module = checker.getSymbolAtLocation(source);
			const file = path.relative(this.root, source.fileName).split(path.sep).join('/');
			return (module ? checker.getExportsOfModule(module) : [])
				.filter(symbol => !used.has(symbol) && !inScripts.has(symbol.name))
				.map(symbol => `${file}#${symbol.name}`);
		}).sort();
	}

	/** The exports that one node uses; a use inside the declaration of the symbol itself is none. */
	private usesOf(node: ts.Node, checker: ts.TypeChecker): readonly ts.Symbol[] {
		if (ts.isImportSpecifier(node) || ts.isExportSpecifier(node)) { return this.namedUse(node, checker); }
		const symbol = this.symbolOf(node, checker);
		const inside = symbol?.declarations?.some(at => ts.findAncestor(node, parent => parent === at));
		return symbol && !inside ? [checker.getExportSymbolOfSymbol(symbol)] : [];
	}

	/** The symbol an identifier names, also for `{ name }`. */
	private symbolOf(node: ts.Node, checker: ts.TypeChecker): ts.Symbol | undefined {
		if (ts.isShorthandPropertyAssignment(node)) { return checker.getShorthandAssignmentValueSymbol(node); }
		return ts.isIdentifier(node) ? checker.getSymbolAtLocation(node) : undefined;
	}

	/** The export an import or re-export with a `from` takes. */
	private namedUse(node: ts.ImportSpecifier | ts.ExportSpecifier, checker: ts.TypeChecker): readonly ts.Symbol[] {
		const from = ts.isImportSpecifier(node) ? node.parent.parent.parent : node.parent.parent;
		const specifier = ts.isImportDeclaration(from) || ts.isExportDeclaration(from) ? from.moduleSpecifier : undefined;
		const module = specifier && checker.getSymbolAtLocation(specifier);
		const name = (node.propertyName ?? node.name).text;
		return module ? checker.getExportsOfModule(module).filter(symbol => symbol.name === name) : [];
	}

	/** Every name a script takes with `const { a, b: c } = await …`. */
	private scriptNames(): ReadonlySet<string> {
		return new Set(this.files('scripts', '.mjs')
			.map(file => ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.ES2022, true))
			.flatMap(source => this.nodes(source))
			.filter(ts.isVariableDeclaration)
			.filter(({ name, initializer }) => ts.isObjectBindingPattern(name) && initializer && ts.isAwaitExpression(initializer))
			.flatMap(({ name }) => ts.isObjectBindingPattern(name) ? name.elements : [])
			.map(element => (element.propertyName ?? element.name).getText()));
	}

	/** A node and everything below it; comments are not nodes. */
	private nodes(node: ts.Node): ts.Node[] {
		const found: ts.Node[] = [node];
		ts.forEachChild(node, child => { found.push(...this.nodes(child)); });
		return found;
	}

	/** Absolute paths of the files with an extension below a folder. */
	private files(folder: string, extension: string): string[] {
		const root = path.join(this.root, folder);
		return fs.readdirSync(root, { recursive: true, encoding: 'utf8' })
			.filter(name => name.endsWith(extension)).map(name => path.join(root, name));
	}
}
