import * as fs from "fs";
import * as path from "path";

/** Project file extensions PackageHub reads: C#, F# and Visual Basic. */
export const PROJECT_EXTENSIONS = ["csproj", "fsproj", "vbproj"] as const;

/** Glob for every project file PackageHub reads. */
export const PROJECT_GLOB = `**/*.{${PROJECT_EXTENSIONS.join(",")}}`;

/** Glob for project files and props files: the files with package lines. */
export const PACKAGE_DOCUMENT_GLOB = `**/*.{${PROJECT_EXTENSIONS.join(",")},props}`;

export function isMsBuildProject(filePath: string): boolean {
    const lower = filePath.toLowerCase();
    return PROJECT_EXTENSIONS.some((extension) => lower.endsWith(`.${extension}`));
}

export function isPackageDocumentPath(filePath: string): boolean {
    return isMsBuildProject(filePath) || filePath.toLowerCase().endsWith(".props");
}

export function isSolutionPath(filePath: string): boolean {
    const lower = filePath.toLowerCase();
    return lower.endsWith(".sln") || lower.endsWith(".slnx");
}

function baseProjectName(filePath: string): string {
    return path.basename(filePath).replace(/\.(csproj|fsproj|vbproj)$/i, "");
}

function projectKey(filePath: string): string {
    const resolved = path.resolve(filePath);
    return process.platform === "linux" ? resolved : resolved.toLowerCase();
}

/** Real paths of project files, so a symlinked path is the same project. */
const realKeys = new Map<string, string>();

function realKey(filePath: string): string {
    const key = projectKey(filePath);
    let real = realKeys.get(key);
    if (real === undefined) {
        try {
            real = projectKey(fs.realpathSync(path.resolve(filePath)));
        } catch {
            real = key;
        }
        realKeys.set(key, real);
    }
    return real;
}

/**
 * Project files that exist on disk, by real path. Used to tell same-named
 * projects apart. A path that does not exist never changes a name.
 */
const knownProjects = new Map<string, string>();

/**
 * Remembers project paths, so two projects with the same file name (for
 * example Orders/Api.csproj and Billing/Api.csproj) get different names.
 */
export function noteProjectPaths(filePaths: Iterable<string>): void {
    for (const filePath of filePaths) {
        if (!filePath || !isMsBuildProject(filePath)) {
            continue;
        }
        const resolved = path.resolve(filePath);
        if (fs.existsSync(resolved)) {
            knownProjects.set(realKey(resolved), resolved);
        }
    }
}

/**
 * Replaces the remembered paths with the projects found in the workspace.
 */
export function setWorkspaceProjectPaths(filePaths: Iterable<string>): void {
    knownProjects.clear();
    realKeys.clear();
    noteProjectPaths(filePaths);
}

/** Forgets every remembered project path. For tests. */
export function forgetProjectPaths(): void {
    knownProjects.clear();
    realKeys.clear();
}

function folderLabel(filePath: string, depth: number): string {
    const parts = path.dirname(path.resolve(filePath)).split(/[\\/]+/).filter(Boolean);
    return parts.slice(-depth).join("/");
}

/**
 * The name PackageHub shows for a project: the file name without its
 * extension. When another known project has the same file name, enough of the
 * parent folders are added to tell them apart ("Orders/Api"). Two projects in
 * the same folder keep their extension ("Foo.csproj", "Foo.fsproj").
 */
export function projectNameFromPath(filePath: string): string {
    const name = baseProjectName(filePath);
    const key = realKey(filePath);
    if (!knownProjects.has(key)) {
        // Only projects that exist and were found are told apart.
        return name;
    }
    const others = [...knownProjects.entries()]
        .filter(([otherKey, otherPath]) => otherKey !== key && baseProjectName(otherPath).toLowerCase() === name.toLowerCase())
        .map(([, otherPath]) => otherPath);
    if (others.length === 0) {
        return name;
    }
    const depthLimit = path.dirname(path.resolve(filePath)).split(/[\\/]+/).filter(Boolean).length;
    for (let depth = 1; depth <= depthLimit; depth += 1) {
        const label = folderLabel(filePath, depth).toLowerCase();
        if (others.every((other) => folderLabel(other, depth).toLowerCase() !== label)) {
            return `${folderLabel(filePath, depth)}/${name}`;
        }
    }
    return path.basename(filePath);
}
