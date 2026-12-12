# Publishing

PackageHub is published to the Visual Studio Marketplace and to Open VSX (used by VSCodium, Cursor, Gitpod and others). Nothing here runs automatically.

## Release workflow

[`.github/workflows/release.yml`](.github/workflows/release.yml) runs only when you start it: **Actions > Release > Run workflow**, on `master`. It never runs on a push or a tag, uses no store token and publishes nothing to the Visual Studio Marketplace or Open VSX.

| Mode | What it does |
| --- | --- |
| `dry-run` (default) | Checks that `package.json`'s version has a dated `CHANGELOG.md` section, runs types, lint, the build and the tests on current VS Code and on the oldest VS Code in `engines.vscode`, then builds `package-hub-<version>.vsix`. The file is on the run page under **Artifacts** for 30 days. |
| `release` | The same, then tags `v<version>` on the commit it ran on and creates the GitHub Release: title `PackageHub <version>`, notes from the `CHANGELOG.md` section, the VSIX attached. It stops if the tag already exists or the run is not on `master`. |

`node scripts/release-notes.mjs [version]` prints the notes it uses.

Each release:

1. On a branch: raise `version` in `package.json`, turn `## [Unreleased]` in `CHANGELOG.md` into `## [x.y.z] - YYYY-MM-DD`, merge.
2. Run the workflow on `master` with `dry-run`. When it is green, run it again with `release`.
3. Download `package-hub-<version>.vsix` from the GitHub Release.
4. Upload the same file to the Visual Studio Marketplace and to Open VSX (below).
5. Check that both listings show the new version.

The manual steps below still work without the workflow.

## Before a release

1. Update `version` in `package.json` and add a section to `CHANGELOG.md`.
2. `npm ci`
3. `npm run pretest` (types, lint, build)
4. `xvfb-run -a npm test` (current VS Code) and `xvfb-run -a npm run test:min` (the oldest VS Code in `engines.vscode`). Drop `xvfb-run -a` on a machine with a display.
5. The README uses relative image paths. `vsce` rewrites them to `github.com/onurkarakus/package-hub/raw/HEAD/...` when it packages, so the images show on the Marketplace and Open VSX only while the GitHub repository is public. Keep README images PNG: `vsce` rejects SVG images in the README.
6. `npm run package:vsix` builds `package-hub-<version>.vsix`. Install it once by hand and check a scan.

## Visual Studio Marketplace

```sh
npx --yes @vscode/vsce login onurkarakus
npx --yes @vscode/vsce publish --packagePath package-hub-<version>.vsix
```

## Open VSX

1. Sign in at https://open-vsx.org with GitHub and sign the publisher agreement.
2. Create an access token in your Open VSX profile settings.
3. The first time only, create the namespace:

   ```sh
   npx --yes ovsx create-namespace onurkarakus -p <token>
   ```

4. Publish the same `.vsix` that went to the Marketplace:

   ```sh
   npm run publish:ovsx -- package-hub-<version>.vsix -p <token>
   ```

   Or set `OVSX_PAT` in the environment and leave out `-p`.

Keep tokens out of the repository and out of shell history (for example `read -s OVSX_PAT; export OVSX_PAT`).

## Compatibility

`engines.vscode` is `^1.74.0`. `@types/vscode` is pinned to the same minor so the code cannot use a newer API by accident. Raise both together, and run `npm run test:min` after.
