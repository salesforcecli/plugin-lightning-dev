# plugin-lightning-dev

Salesforce CLI (`sf`) plugin for local Lightning Web Component development. TypeScript, oclif, yarn v1, wireit.

## Commands

Each command lives in `src/commands/lightning/dev/` with help text in `messages/lightning.dev.<name>.md`.

- `sf lightning dev app`: preview a Lightning Experience app
- `sf lightning dev site`: preview an Experience Builder site
- `sf lightning dev component`: preview components in isolation

User-facing text goes in `messages/`, not inline in `src/`.

## Layout

- `src/commands/`, `src/shared/`, `src/lwc-dev-server/`, `src/types/`: source
- `test/`: `*.test.ts` unit tests (mocha), `*.nut.ts` integration tests (Playwright-driven), `test/projects/` fixtures
- `lib/`, `.wireit/`, `.eslintcache`, `__lwr_cache__/`: generated and gitignored. Never edit or commit.

## Build and test

Node >=20 (`engines`); Volta pins node and yarn in `package.json`.

```bash
yarn install && yarn build   # wireit: compile + lint, incremental
yarn test:only               # unit tests: nyc mocha "test/**/*.test.ts"
yarn test                    # everything CI and pre-push run (see below)
yarn test:nuts               # integration tests; installs Playwright browsers, slow
yarn format                  # prettier
```

`yarn test` runs `test:compile`, `test:only`, `test:command-reference`, `test:deprecation-policy`, `lint`, `test:json-schema`, and `link-check`. Adding or changing a flag or command can fail `test:deprecation-policy`; regenerate with `yarn update-snapshots` and commit `command-snapshot.json`.

Tests use mocha, chai, sinon, and esmock (`.mocharc.json`). The `jest.config.js` under `test/projects/sfdx-lwc-project` belongs to a fixture project, not this repo's tests. Coverage thresholds come from `@salesforce/dev-config/nyc` (50%).

Husky runs `node .husky/check-versions.js`, `yarn lint`, and prettier on staged files at commit, and `yarn build && yarn test` on push.

## Stale build state

If wireit or tsc output contradicts the source (phantom type errors, "Cannot find module" for existing modules, lint errors on untouched files), reset:

```bash
yarn clean-all && yarn install && yarn build
```

For a stale lint cache only, delete `.eslintcache`.

## API versions

The plugin loads a different `@lwc/sfdx-local-dev-dist` build per org API version. Supported versions are the keys of `apiVersionMetadata` in `package.json`, backed by the `@lwc/sfdx-local-dev-dist-<version>` aliases in the same file. Loading logic is in `src/shared/dependencyLoader.ts`.

To add, deprecate, or remove a version, follow `.agents/skills/release-cutover/SKILL.md`. Branching and npm tags are in `CONTRIBUTING.md`.
