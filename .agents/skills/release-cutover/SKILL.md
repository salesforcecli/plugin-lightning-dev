---
name: release-cutover
description: Run the per-release org API version cutover in plugin-lightning-dev, which adds an `@lwc/sfdx-local-dev-dist` build to `apiVersionMetadata`, removes old builds, or deprecates a version through `maxDeprecatedApiVersion`. Use when someone mentions a release cutover, CLCO, R2b, or a new Salesforce release for this plugin (e.g. "do the 268 cutover", "summer27", "add API 70 support"). Also use it for adding, deprecating, or removing an org API version in this plugin, or when an org fails with "This version of the plugin supports only versions ...". Not for Apex or metadata `<apiVersion>` changes.
---

# Release cutover: org API versions

The plugin loads a different `@lwc/sfdx-local-dev-dist` build for each org API version. Builds are registered in `package.json` and selected at runtime by `src/shared/dependencyLoader.ts`. Each Salesforce release adds one API version. This skill keeps the supported set moving with the releases.

This skill covers only the API version changes in code. Patch branches, major version bumps, and npm dist-tag promotion are a separate process; see `CONTRIBUTING.md` ("Release process").

## Pick the PR

Each Salesforce release has a core branch number R and an API version N = (R − 128) / 2. For example, 266 → 69.0 and 268 → 70.0. The table at the bottom of `CONTRIBUTING.md` lists both.

| Event for release N                    | PR                                                                        | Why then                                                                                                                                                                                                                          |
| -------------------------------------- | ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **CLCO** (code line cutover)           | **CLCO PR:** add N.0 and remove every version ≤ `maxDeprecatedApiVersion` | Sandbox previews of release N start soon after CLCO. Without N.0, those orgs fail with `error.org.api-unsupported`. The removed versions were deprecated at the previous R2b, so users have had a full release cycle of warnings. |
| **R2b** (most prod orgs upgraded to N) | **R2b PR:** deprecate N−2                                                 | N−2 orgs upgraded a release ago. The version is now reachable only with an explicit `--api-version` or the `org-api-version` config. A warning now gives users one cycle before the version is removed at the next CLCO.          |

At steady state, between R2b and the next CLCO, the supported set is: N−2 (deprecated), N−1, and N.

Before any change, read `package.json` (`apiVersionMetadata` and the `@lwc/sfdx-local-dev-dist*` dependencies) and `maxDeprecatedApiVersion` in `src/shared/dependencyLoader.ts`. The code is the source of truth. Past cutovers sometimes happened early or late, so don't assume the repo matches the table above.

Then work out N and the event:

- **At CLCO**, N is the highest `apiVersionMetadata` key + 1.
- **At R2b**, N is the highest key, which was added at the last CLCO.
- If the user names a release, check it against the repo. If the two disagree, stop and ask.
- If you don't know which event the user is at, ask them; don't guess dates.

Tell the user what is supported and deprecated now, and what the PR will change.

Each PR starts from a fresh branch off the latest `main`.

## CLCO PR: add N.0, remove deprecated versions

The add and the remove edit the same `package.json` blocks and `yarn.lock`, so they share one install, one lockfile change, and one review.

### 1. Have the user pick the LWC build for N.0

Only the LWC team knows which build targets release N, so don't choose one yourself.

1. Gather the candidates:
   - `npm view @lwc/sfdx-local-dev-dist dist-tags --json`. The package has release-named tags such as `spring26` and `summer26`, plus `latest` and `canary`. Ignore `canary`; it is only used for testing.
   - `npm view @lwc/sfdx-local-dev-dist time --json`, for publish dates.
2. Ask the user to choose. Use a multiple-choice prompt (for example AskUserQuestion) if one is available. Offer only candidates that exist, each with its version and publish date:
   - the release-named tag for release N (e.g. `summer27` for 268), if it exists. Put it first, since it's the LWC team's own label for the release;
   - `latest`;
   - the range N−1 already pins, which reuses the previous build.

   If two options resolve to the same version, show them as one and say so. For example, if `latest` equals N−1's pin, the LWC team probably hasn't published a release-N build yet. Release-named tags don't always match what the repo pinned for that release, so present the evidence and let the user decide.

3. Call the chosen version X.Y.Z.

### 2. Add N.0 to `package.json`

Use a file-edit tool, not `sed`/`sd`; multi-line regex replacements in JSON fail silently. All three edits use the same `~X.Y.Z` range:

- add the dependency `"@lwc/sfdx-local-dev-dist-N.0": "npm:@lwc/sfdx-local-dev-dist@~X.Y.Z"`, keeping version order;
- add `apiVersionMetadata["N.0"] = { "dependencies": { "@lwc/sfdx-local-dev-dist": "~X.Y.Z" } }`;
- set the base `"@lwc/sfdx-local-dev-dist"` dependency to `~X.Y.Z`. `.husky/check-versions.js` requires the base range to equal the highest-numbered alias. If the base is already `~X.Y.Z`, there's nothing to change.

Then add `'N.0': typeof import('@lwc/sfdx-local-dev-dist-N.0');` to the `LwcDistModules` map in `test/shared/dependencyLoader.test-d.ts`, keeping version order. Without the entry, `tsc` fails with `Property '"N.0"' is missing`. If the new build fails the `LwcModule` check, its exports have changed shape. Stop and show the user the `tsc` error; don't loosen `LwcModule` to make it pass.

No other source change is needed: `resolveApiVersion` and the "supports only versions ..." message both read `apiVersionMetadata`.

Past example: commit `78eead5` ("add API version 69.0 support for 266 cutover"). Ignore its `src/types/aliased-deps.d.ts` change; that file no longer exists.

### 3. Remove deprecated versions

1. **Find what to remove:** every `apiVersionMetadata` key with major ≤ `maxDeprecatedApiVersion`. If none exist, say so and skip to step 4.
2. **Confirm with the user.** List each version you will remove with its alias and pinned range, and wait for a yes before editing. This is the step that drops support.
3. **Edit `package.json`:** delete those `apiVersionMetadata` entries and their `@lwc/sfdx-local-dev-dist-<v>` aliases. Don't touch the base dependency; it tracks the highest version, which stays.
4. **Leave `maxDeprecatedApiVersion` unchanged.** Removed versions fail in `resolveApiVersion` before the deprecation check runs, so the constant is harmless. The next deprecation bumps it.
5. **Update `test/shared/dependencyLoader.test.ts`.** The deprecation tests loop over specific versions and expect each one to load. A removed version now throws "supports only" and fails the test. Delete the removed versions from that loop. If no supported version is deprecated anymore, remove the "emits a deprecation warning" tests. Keep the "does not emit" tests and point them at versions that still exist.
6. **Update `test/shared/dependencyLoader.test-d.ts`.** Delete the removed versions' entries from the `LwcDistModules` map. Each entry imports its alias, so after `yarn install` drops the alias, the leftover entry fails to resolve in `tsc -p ./test`.

### 4. Install

After all edits, run `yarn install`, then `yarn dedupe-lockfile`. CI runs `yarn dedupe-lockfile:check` and fails on a non-deduped lockfile.

### 5. Ask the user about semver

Dropping support can count as breaking (`feat!:` / `BREAKING CHANGE`, which means a major release) or as a `fix:`. That is a release-management decision; don't pick one silently. If nothing was removed, the PR is an add only, and past adds used `fix:`.

## R2b PR: deprecate N−2

1. **Edit `src/shared/dependencyLoader.ts`:** set `maxDeprecatedApiVersion` to N−2. No other source change is needed. `loadLwcModule` emits `warning.org.api-deprecated` (in `messages/shared.utils.md`) through `Lifecycle.emitWarning`, the same channel sf-plugins-core uses for its own `--api-version` deprecations. `SfCommand` prints the warning when the command finishes and adds it to the `--json` `warnings` array.
2. **Update `test/shared/dependencyLoader.test.ts`:**
   - add N−2 to the "emits a deprecation warning" loop;
   - update the expected `'<v>.0 and earlier is deprecated'` text to N−2;
   - point the "does not emit a deprecation warning for API version …" test at N−1, since its current version may now be deprecated.

Past example: commit "feat: deprecate org API versions 67.0 and earlier" (`5a9a8b3` on its original branch; if that hash isn't on `main`, find the commit by subject with `git log --grep`).

## Verify before calling a PR done

Run all of these and report the actual output:

- `node .husky/check-versions.js`: aliases and metadata agree, and the base dep matches the highest alias. It prints nothing on success; exit code 0 means pass.
- `yarn dedupe-lockfile:check`
- `yarn build`
- `npx tsc -p ./test --pretty`: type-checks `test/shared/dependencyLoader.test-d.ts`. Mocha doesn't load that file, so this is its only check.
- `npx mocha test/shared/dependencyLoader.test.ts` for a fast check, then `yarn test:only` for all unit tests, then the full `yarn test`.
- Wireit caches results, so a script it reports as skipped or fresh didn't run. If a result matters, run the underlying command directly: `npx nyc mocha "test/**/*.test.ts"` or `npx eslint src test`.
- For the R2b PR: temporarily set the constant one lower, confirm the N−2 test fails, then restore it.
- `git status` should show only the files the PR is meant to change:
  - CLCO PR, add only: `package.json`, `yarn.lock`, `test/shared/dependencyLoader.test-d.ts`.
  - CLCO PR with removals: `package.json`, `yarn.lock`, `test/shared/dependencyLoader.test.ts`, `test/shared/dependencyLoader.test-d.ts`.
  - R2b PR: `src/shared/dependencyLoader.ts`, `test/shared/dependencyLoader.test.ts`.

## Commits and PRs

- Use conventional commits. Commit messages don't need a GUS work item.
- PR titles must end with a GUS work item, as in `fix: add API version 69.0 support for 266 cutover @W-24749796@`. Ask the user for the W-number; don't invent one.
- In the PR description, say which release event the PR belongs to, and list the supported and deprecated versions before and after the change.
- Don't commit, push, or open the PR without the user's go-ahead.
