# Contributing to ExploreASL GUI

We welcome fixes, research workflow examples, documentation and tests. Start by
[searching the issues](https://github.com/MauricePasternak/ExploreASL-GUI/issues).
For a new workflow, describe the research problem, the input data and the
expected result before proposing changes. Use public or synthetic examples.
Remove participant information, private paths and credentials from reports.

## Run the desktop app

Use a current Node.js 22.x (at least 22.22.2), [pnpm](https://pnpm.io/installation)
12.16.1 as pinned in [package.json](package.json), [stable Rust](https://rustup.rs/)
with Cargo, rustfmt and Clippy, and the [Tauri v2 platform prerequisites](https://v2.tauri.app/start/prerequisites/).
For example, Linux builds need WebKitGTK 4.1 development files. Use a desktop
session for the app. For a contribution, clone your fork instead of upstream.

```sh
git clone --branch develop https://github.com/MauricePasternak/ExploreASL-GUI.git
cd ExploreASL-GUI
pnpm install --frozen-lockfile
pnpm tauri dev
```

`pnpm tauri dev` starts Vite itself via [beforeDevCommand](src-tauri/tauri.conf.json).
Do not start `pnpm dev` alongside it. `pnpm dev` alone serves the frontend
without native settings, dialogs, filesystem access or execution. To try a
project, [configure an execution profile](docs/setup.md#add-an-execution-profile).
The app requires `project.easl` schema 2. Create new projects on a fresh,
writable copy of the input data without `project.easl` or `derivatives/`.

## Where to make changes

- [User guides](docs/index.md) explain the workflows. The [canonical specs](openspec/specs/)
  define behavior. Read the relevant specs first, especially for execution,
  filesystem permissions and process handling. For a behavior change, follow
  the [OpenSpec conventions](openspec/config.yaml) in `openspec/changes/`.
  Flag breaking changes, use `SHALL` or `MUST` for requirements and
  `#### Scenario:` for examples. Keep specs and guides in sync with behavior.
- [React and TypeScript](src/) handle views and form drafts. The [Rust backend](src-tauri/README.md)
  owns project defaults, validation, accepted edits, saving and execution results.
  `project.easl` is project-local JSON. Accepted edits autosave after two seconds
  of inactivity. Global settings and recent paths live in `settings.json` in
  the app data directory. Debug builds also write `exploreasl-gui-logs/dev.log`
  under the operating system's temporary directory.
- Keep terminology explicit: BIDS **Subject / Session / Run / Modality** maps to
  ExploreASL **Subject / Visit / Session / Scan**. In particular, a GUI run is
  an ExploreASL session.
- Follow the [repository conventions](AGENTS.md). Use Tauri or Rust path APIs
  instead of machine-specific paths. Use static imports, add `data-testid` to
  components, keep hook dependencies complete and avoid synchronous state
  updates in effects or ref access during render.

### Typed desktop commands

Define commands and exposed types in Rust. Use `commands` from
[`src/lib/ipc.ts`](src/lib/ipc.ts) rather than calling `invoke` directly.
Use generated `_Serialize` types for responses and `_Deserialize` for requests
when the shapes differ. Handle typed `status: "error"` results separately from
thrown framework errors. Validate external data at runtime.

After changing a command or exposed type, run `pnpm bindings:generate` and
include the updated `src/generated/bindings.ts`. `pnpm typecheck` runs
`pnpm bindings:check` before TypeScript and does not regenerate the file.
Upgrade the pinned Specta and Tauri Specta versions together.

## Verify without MATLAB

After installing the dependencies, run these checks from the repository root:

```sh
pnpm test:frontend src/lib/interRaterAgreement.test.ts
cargo test --locked --manifest-path src-tauri/Cargo.toml -p exploreasl_gui committed_inheritance_fixture_has_expected_effective_metadata
```

These tests check reviewer agreement and [synthetic BIDS metadata](test/fixtures/bids-inheritance/README.md)
without an execution profile. They do not validate cerebral blood flow estimates.

## Test and submit

Branch from `develop`. Keep the change focused and add regression coverage for
changed behavior. Start with the [small checks without MATLAB](#verify-without-matlab)
and the [synthetic BIDS fixture](test/fixtures/bids-inheritance/README.md).
Tests should not depend on private study folders. In component tests that mount
React, register `afterEach(cleanup)` locally. Put small Rust suites in
`<module>_test.rs` and package tests in `<crate>/tests/<module>.rs`.

- `pnpm test:frontend <file>` runs a focused Vitest suite. Use `pnpm test:watch`
  while editing or `pnpm test:frontend` for all frontend tests.
- `pnpm test:backend` runs Cargo tests. `pnpm test` runs frontend and backend.
- [Native end-to-end tests](e2e-tests/README.md) require a separate dependency
  install (`pnpm --dir e2e-tests install --frozen-lockfile`) and `tauri-driver`.
  `pnpm test:e2e` builds its debug app. Real processing is a separate opt-in run.

Format only the files you changed. Before submitting code, run the checks
below from the repository root. For the spec checks, install the CLI version
used by [CI](.github/workflows/ci.yml): `npm install --global @fission-ai/openspec@2.0.0`.

```sh
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm spec:validate
pnpm spec:doctor
```

Use [Conventional Commits](https://www.conventionalcommits.org/), for example
`fix(import): preserve session labels`. Open a [pull request](.github/pull_request_template.md)
against `develop` with the issue or spec, what changed, checks run and relevant
screenshots. Add a release-note label if you have access. Only `develop` and
`hotfix/*` branches can [target main](.github/workflows/restrict-main-prs.yml).

## Preview and build the documentation

From the repository root, use [uv](https://docs.astral.sh/uv/) to run
`uvx mkdocs@2.0.dev6 serve`. Restart the preview after adding or renaming pages.
Run `uvx mkdocs@2.0.dev6 build` to generate the static site in `site/`.

## Release procedure for maintainers

1. Update the release notes and review [CITATION.cff](CITATION.cff).
   Ensure `package.json`, `src-tauri/tauri.conf.json` and `src-tauri/Cargo.toml`
   have the same new semantic version on `main`.
2. Confirm the GitHub secrets `TAURI_SIGNING_PRIVATE_KEY` and
   `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` and repository variable
   `TAURI_UPDATER_PUBKEY` are configured. Never print or commit private keys.
3. Run the manual [Release workflow](.github/workflows/release.yml) on `main`.
   It creates or reuses an unpublished draft for the tag. Check the notes,
   Linux x64 (Debian/AppImage), Windows x64 (MSI/NSIS) and macOS (Apple silicon/Intel)
   artifacts, updater signatures and `latest.json`.
4. Test the installers, then publish the reviewed draft. Verify an in-app
   update from the previous release once the published update feed is live.
   Updater signatures are separate from OS signing: macOS uses ad hoc signing
   and Windows builds have no Authenticode signature.
