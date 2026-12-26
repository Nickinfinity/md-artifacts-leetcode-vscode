import type { RuleViolation, SourceRule, SourceUnit } from 'md-artifacts-client-lib-ts/testing';
import * as ts from 'typescript';

/**
 * Refuses a member of a module, such as `vscode.window`, outside the files that may use it. Only
 * expressions count: a type or a comment calls nothing.
 *
 * Limits: a module handed on whole (`use(vscode)`), copied to another name, or loaded with
 * `await import(…)` is not followed.
 *
 * Pattern: Specification (concrete)
 *
 * @example
 * new IdentifierDoorRule('vscode', ['window'], ['ports/vs-choice-prompt.ts']);
 */
export class IdentifierDoorRule implements SourceRule {
	readonly name = 'identifier-door';

	/**
	 * Takes the door and its owners.
	 *
	 * @param module - The module name as written in an import.
	 * @param members - The members of it that only the owners may use.
	 * @param owners - Files, or folders that end in `/`.
	 * @example
	 * new IdentifierDoorRule('vscode', ['window'], ['ports/']);
	 */
	constructor(
		private readonly module: string,
		private readonly members: readonly string[],
		private readonly owners: readonly string[],
	) {}

	/**
	 * Checks one file.
	 *
	 * @param unit - The file to check.
	 * @returns One entry per use; `subject` is `<module>.<member>`, whatever the file calls the module.
	 * @example
	 * rule.check(new SourceUnit('services/a.ts', "import * as vs from 'vscode'; vs.window;")); // `vscode.window`
	 */
	check(unit: SourceUnit): readonly RuleViolation[] {
		if (unit.within(this.owners)) { return []; }
		const nodes = [...unit.nodes()];
		const names = new Set(nodes.flatMap(node => this.moduleName(node)));
		return nodes.flatMap(node => {
			const member = this.imported(node) ?? this.read(unit, node, names);
			return member !== undefined && this.members.includes(member)
				? [{ rule: this.name, path: unit.path, line: unit.lineOf(node), subject: `${this.module}.${member}` }]
				: [];
		});
	}

	/**
	 * Finds the name under which a node imports the whole module.
	 *
	 * @param node - Any node of the file.
	 * @returns The local name, or nothing.
	 * @example
	 * // import * as vs from 'vscode'  → ['vs']
	 * this.moduleName(node);
	 */
	private moduleName(node: ts.Node): string[] {
		if (ts.isImportEqualsDeclaration(node)) {
			const from = node.moduleReference;
			return ts.isExternalModuleReference(from) && this.isModule(from.expression) ? [node.name.text] : [];
		}
		return ts.isNamespaceImport(node) && this.isModule(node.parent.parent.moduleSpecifier) ? [node.name.text] : [];
	}

	/**
	 * Finds the member that an import takes out of the module.
	 *
	 * @param node - Any node of the file.
	 * @returns The member, or `undefined` for a type and for anything else.
	 * @example
	 * // import { window as w } from 'vscode'  → 'window'
	 * this.imported(node);
	 */
	private imported(node: ts.Node): string | undefined {
		if (!ts.isImportSpecifier(node) || node.isTypeOnly || !this.isModule(node.parent.parent.parent.moduleSpecifier)) {
			return undefined;
		}
		return node.parent.parent.phaseModifier === ts.SyntaxKind.TypeKeyword ? undefined : (node.propertyName ?? node.name).text;
	}

	/**
	 * Finds the member that an expression or a destructuring reads.
	 *
	 * @param unit - The file that holds the node.
	 * @param node - Any node of it.
	 * @param names - The names the file gives the whole module.
	 * @returns The member, or `undefined`.
	 * @example
	 * // vs.window, vs['window'], const { window } = vs  → 'window'
	 * this.read(unit, node, names);
	 */
	private read(unit: SourceUnit, node: ts.Node, names: ReadonlySet<string>): string | undefined {
		const isModule = (value: ts.Expression | undefined): boolean => {
			const inner = value && unit.unwrap(value);
			return inner !== undefined && ts.isIdentifier(inner) && names.has(inner.text);
		};
		if (ts.isPropertyAccessExpression(node)) {
			return isModule(node.expression) ? node.name.text : undefined;
		}
		if (ts.isElementAccessExpression(node)) {
			return isModule(node.expression) && ts.isStringLiteralLike(node.argumentExpression) ? node.argumentExpression.text : undefined;
		}
		if (ts.isBindingElement(node) && ts.isVariableDeclaration(node.parent.parent)) {
			return isModule(node.parent.parent.initializer) ? (node.propertyName ?? node.name).getText(unit.ast) : undefined;
		}
		return undefined;
	}

	/**
	 * Says whether a specifier names the module.
	 *
	 * @param specifier - The node after `from` or inside `require(…)`.
	 * @returns `true` for a literal equal to the module name.
	 * @example
	 * // 'vscode'  → true
	 * this.isModule(node);
	 */
	private isModule(specifier: ts.Expression): boolean {
		return ts.isStringLiteralLike(specifier) && specifier.text === this.module;
	}
}
