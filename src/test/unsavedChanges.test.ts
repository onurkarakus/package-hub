import * as assert from "assert";
import * as fs from "fs";
import * as path from "path";
import * as vscode from "vscode";

/**
 * Removing unused PackageVersion entries writes Directory.Packages.props.
 * When that file has unsaved edits, PackageHub asks first and never saves
 * them without the user's choice.
 */
suite("Unsaved changes before a write", () => {
    const note = "<!-- unsaved note -->\n";
    let props = "";
    let original = "";
    const window = vscode.window as unknown as Record<string, unknown>;
    const saved: Record<string, unknown> = {};

    function answerWarnings(choice: "save" | "cancel", asked: string[]): void {
        window.showQuickPick = async (items: unknown) => await items;
        window.showErrorMessage = async () => undefined;
        window.showWarningMessage = async (message: string, ...rest: unknown[]) => {
            asked.push(message);
            const last = rest[rest.length - 1];
            if (message.includes("unsaved changes") && choice === "cancel") {
                return undefined;
            }
            return typeof last === "string" ? last : undefined;
        };
    }

    async function openWithUnsavedNote(): Promise<vscode.TextDocument> {
        fs.writeFileSync(props, original.replace("</ItemGroup>", "  <PackageVersion Include=\"Unused.Sample\" Version=\"1.0.0\" />\n  </ItemGroup>"));
        const document = await vscode.workspace.openTextDocument(props);
        await vscode.window.showTextDocument(document);
        const edit = new vscode.WorkspaceEdit();
        edit.insert(document.uri, new vscode.Position(0, 0), note);
        await vscode.workspace.applyEdit(edit);
        assert.ok(document.isDirty);
        return document;
    }

    suiteSetup(async () => {
        props = path.join(vscode.workspace.workspaceFolders![0].uri.fsPath, "Directory.Packages.props");
        original = fs.readFileSync(props, "utf8");
        for (const name of ["showQuickPick", "showWarningMessage", "showErrorMessage"]) {
            saved[name] = window[name];
        }
        await vscode.extensions.all.find((extension) => extension.packageJSON?.name === "package-hub")?.activate();
    });

    teardown(async () => {
        Object.assign(window, saved);
        await vscode.commands.executeCommand("workbench.action.revertAndCloseActiveEditor");
        fs.writeFileSync(props, original);
    });

    test("cancel writes nothing and keeps the edit unsaved", async function () {
        this.timeout(240000);
        const document = await openWithUnsavedNote();
        const asked: string[] = [];
        answerWarnings("cancel", asked);
        await vscode.commands.executeCommand("packageHub.removeUnusedCentralVersions");
        const disk = fs.readFileSync(props, "utf8");
        assert.ok(asked.some((message) => message.includes("unsaved changes")), asked.join(" | "));
        assert.ok(disk.includes("Unused.Sample"));
        assert.ok(!disk.includes("unsaved note"));
        assert.ok(document.isDirty);
    });

    test("save and continue keeps the user's edit and removes the version", async function () {
        this.timeout(240000);
        const document = await openWithUnsavedNote();
        const asked: string[] = [];
        answerWarnings("save", asked);
        await vscode.commands.executeCommand("packageHub.removeUnusedCentralVersions");
        const disk = fs.readFileSync(props, "utf8");
        assert.ok(asked.some((message) => message.includes("unsaved changes")), asked.join(" | "));
        assert.ok(!disk.includes("Unused.Sample"));
        assert.ok(disk.startsWith(note));
        assert.ok(!document.isDirty);
    });
});
