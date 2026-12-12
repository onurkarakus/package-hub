import * as assert from "assert";
import * as fsSync from "fs";
import * as os from "os";
import * as path from "path";
import { parsePackageListJson } from "../services/PackageList";
import {
    forgetProjectPaths,
    isMsBuildProject,
    isPackageDocumentPath,
    isSolutionPath,
    noteProjectPaths,
    projectNameFromPath,
} from "../services/projectFiles";

suite("Project files", () => {
    test("C#, F# and Visual Basic projects are MSBuild projects", () => {
        assert.strictEqual(isMsBuildProject("/w/App.csproj"), true);
        assert.strictEqual(isMsBuildProject("/w/Lib.FSPROJ"), true);
        assert.strictEqual(isMsBuildProject("/w/Legacy.vbproj"), true);
        assert.strictEqual(isMsBuildProject("/w/Directory.Build.props"), false);
        assert.strictEqual(isMsBuildProject("/w/App.sln"), false);
    });

    test("package documents include props files", () => {
        assert.strictEqual(isPackageDocumentPath("/w/Directory.Packages.props"), true);
        assert.strictEqual(isPackageDocumentPath("/w/Legacy.vbproj"), true);
        assert.strictEqual(isPackageDocumentPath("/w/readme.md"), false);
    });

    test("both solution formats are solutions", () => {
        assert.strictEqual(isSolutionPath("/w/App.sln"), true);
        assert.strictEqual(isSolutionPath("/w/App.slnx"), true);
        assert.strictEqual(isSolutionPath("/w/App.csproj"), false);
    });

    test("the project name drops the extension", () => {
        assert.strictEqual(projectNameFromPath("/w/Legacy/Legacy.vbproj"), "Legacy");
    });

    suite("same-named projects", () => {
        let root = "";
        const project = (relative: string) => {
            const file = path.join(root, relative);
            fsSync.mkdirSync(path.dirname(file), { recursive: true });
            fsSync.writeFileSync(file, "<Project />");
            return file;
        };
        setup(() => {
            forgetProjectPaths();
            root = fsSync.mkdtempSync(path.join(os.tmpdir(), "packagehub-names-"));
        });
        teardown(() => {
            forgetProjectPaths();
            fsSync.rmSync(root, { recursive: true, force: true });
        });

        test("get their parent folder in the name", () => {
            const orders = project("Orders/Api.csproj");
            const billing = project("Billing/Api.csproj");
            const web = project("Web/Web.csproj");
            noteProjectPaths([orders, billing, web]);
            assert.strictEqual(projectNameFromPath(orders), "Orders/Api");
            assert.strictEqual(projectNameFromPath(billing), "Billing/Api");
            assert.strictEqual(projectNameFromPath(web), "Web");
        });

        test("in one folder keep their extension", () => {
            const cs = project("Foo/Foo.csproj");
            const fs = project("Foo/Foo.fsproj");
            noteProjectPaths([cs, fs]);
            assert.strictEqual(projectNameFromPath(cs), "Foo.csproj");
            assert.strictEqual(projectNameFromPath(fs), "Foo.fsproj");
        });

        test("a path that does not exist changes no name", () => {
            const real = project("Orders/Api.csproj");
            noteProjectPaths([real, path.join(root, "Gone", "Api.csproj")]);
            assert.strictEqual(projectNameFromPath(real), "Api");
            assert.strictEqual(projectNameFromPath(path.join(root, "Gone", "Api.csproj")), "Api");
        });

        test("stay apart in a package list", () => {
            const orders = project("Orders/Api.csproj");
            const billing = project("Billing/Api.csproj");
            const json = JSON.stringify({
                version: 1,
                projects: [
                    { path: orders, frameworks: [{ framework: "net8.0", topLevelPackages: [{ id: "Newtonsoft.Json", requestedVersion: "12.0.1", resolvedVersion: "12.0.1" }] }] },
                    { path: billing, frameworks: [{ framework: "net8.0", topLevelPackages: [{ id: "Newtonsoft.Json", requestedVersion: "13.0.1", resolvedVersion: "13.0.1" }] }] },
                ],
            });
            const pkg = parsePackageListJson(json, "installed").packages[0];
            assert.deepStrictEqual(pkg.projects, ["Orders/Api", "Billing/Api"]);
            assert.deepStrictEqual(pkg.projectPaths, { "Orders/Api": orders, "Billing/Api": billing });
            assert.deepStrictEqual(pkg.versionByProject, { "Orders/Api": "12.0.1", "Billing/Api": "13.0.1" });
        });
    });
});
