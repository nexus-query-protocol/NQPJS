# npm Publish Plan — `@nqp` packages

**Status:** plan, nothing published yet. The `nqp` npm organization exists and owns the `@nqp` scope, so the package names are reserved and there is no need to rush. The server-repo blockers, CI and the release workflow are implemented (see [Releasing a package](#releasing-a-package)); the client repo and the `latest` gate are not.

## Scope

| Repo | Packages |
|------|----------|
| `NQPJS` (this repo) | `@nqp/core`, `@nqp/node`, `@nqp/postgresql`, `@nqp/pg`, `@nqp/prisma`, `@nqp/fastify`, `@nqp/cli` |
| `nqp-client` (separate repo, local only) | `@nqp/ts-core`, `@nqp/ts-client`. Held back; see [Client packages](#client-packages) |

## Decisions

| Topic | Decision | Why |
|-------|----------|-----|
| Version and tag | First release `1.0.0-beta.0` under the `next` dist-tag; promote to `1.0.0` on `latest` after the gate in step 5 | The mutation paths are verified only against fakes and PGlite, never a real PostgreSQL, pool or Prisma client. `1.0.0` on `latest` is a semver promise |
| Publishing | Only from GitHub CI/CD, triggered by a GitHub release event; never from a developer machine | Auditable, provenance-backed releases |
| Release unit | One release (and git tag) per package version. The tag decides which single package is published | Every package has its own npm registry entry and version, so packages are published separately |
| Tag format | `<package-dir>-v<version>`, for example `core-v1.0.0-beta.0`, `pg-v1.0.0-beta.0` | Maps unambiguously to `packages/<package-dir>`; the version must equal that package's `package.json` version |
| Versioning | Independent versions per package, bumped explicitly (Changesets may generate changelogs and bumps) | Packages are released separately, so versions are not forced into lockstep. The first release of all seven is `1.0.0-beta.0` |
| Publish order | Dependencies first: `core`, `node`, `postgresql`, then `pg`, `prisma`, `fastify`, `cli`. A dependent's internal ranges must resolve to versions already on npm | Separate releases can otherwise publish a package whose dependency does not exist yet |
| Package manager | Use the pnpm version pinned in the root `package.json`, with `pnpm-lock.yaml` | Consistent workspace installs, builds and packaging |
| Internal dependencies | Use `workspace:^` for internal packages | pnpm links workspace packages locally and rewrites these to version ranges when packing or publishing |
| Error identity | Replace `instanceof NqpProtocolError` in `pg`, `prisma` and `fastify` with a `Symbol.for(...)` brand check | With two copies of `@nqp/node`, `instanceof` fails and every mapped error silently becomes a 500 |
| Module format | ESM-only, `engines.node >=20`, stated in each README | Everything is already ESM |
| Access and security | `publishConfig.access: "public"`, 2FA enforced on the org, releases from CI only with `--provenance`, prefer npm trusted publishing (OIDC) over a long-lived token | Provenance needs a public GitHub repo and a matching `repository` field |

## Blockers to fix before the first publish

**Server repo**

- The CLI entry (`packages/cli/src/index.ts`) has no `#!/usr/bin/env node`, so the `nqp` command fails on macOS and Linux.
- No package has `repository` (with `directory`), `homepage`, `bugs`, `engines` or `publishConfig`.
- `deprecated_index.*` is shipped in six tarballs (unreachable through `exports`, but dead weight). Source maps point at `src` files that are not shipped: exclude the former and drop or embed the latter.
- `packages/pg/README.md` and `packages/prisma/README.md` are internal file-layout notes; rewrite them as user documentation (install, usage, ESM-only, peer dependencies).
- No CI and no release workflow.

**Client repo**

- The tarballs contain `src` but no `dist` (the repo `.gitignore` excludes it and there is no `files` field), so they would be broken. Add `"files": ["dist"]` and a `prepack` build.

## Releasing a package

Implemented in `.github/workflows/ci.yml`, `.github/workflows/release.yml` and `scripts/resolve-release.mjs`.

1. Set the package version (with Changesets: `pnpm changeset`, then `pnpm version-packages`) and merge to `main`. Changesets only manages versions and changelogs; it does not publish.
2. Publish dependencies first (`core`, `node`, `postgresql`, then `pg`, `prisma`, `fastify`, `cli`).
3. Create a GitHub release with tag `<package-dir>-v<version>`, for example `core-v1.0.0-beta.0`. Mark prerelease versions as a pre-release.
4. The release workflow resolves the package from the tag, checks the version, registry state and internal dependencies, builds and tests it, then publishes only that package with provenance. It runs in the `npm-publish` GitHub environment, which should require approval.

One-time setup on GitHub and npm (not done by the repository): create the `npm-publish` environment and add an `NPM_TOKEN_NQPJS` secret to it. Use a granular npm access token with read and write access to the `@nqp` packages in the `nqp` organization. The workflow passes it to `pnpm publish` as `NODE_AUTH_TOKEN` (written to `.npmrc` by `actions/setup-node`), and only the publish step can see it. Trusted publishing (OIDC) can replace the token later.

## Rollout

1. **Prepare.** Fix the blockers above: metadata, shebang, brand check, tarball contents, READMEs and Changesets config. Verify the resulting internal version ranges, especially for prereleases.
2. **CI.** Install with `pnpm install --frozen-lockfile`, then build, test and run `pnpm run conformance` on every push and pull request. A separate release workflow, triggered by the GitHub `release: published` event, publishes with provenance (`id-token: write` permission, `environment` protection for approval).

   The release workflow must:
   - Parse the release tag (`<package-dir>-v<version>`) and fail on an unknown package or a malformed tag.
   - Check that the version equals `packages/<package-dir>/package.json`, and that the package is not private.
   - Derive the dist-tag from the version: a prerelease (`-beta.0`) uses `next`, a stable version uses `latest`. Mark prerelease GitHub releases accordingly.
   - Install, build and test the target package and its dependencies, then run `pnpm --filter "@nqp/<package>" publish --provenance --access public --tag <dist-tag>`. Only that package is published.
   - Check that the exact versions of its internal dependencies already exist on npm.
   - Refuse to republish a version that already exists on npm.
3. **Verify the tarballs.**
   - Build, then run `pnpm --filter "@nqp/*" -r pack --dry-run` to inspect all seven package contents. Omit `--dry-run` to create tarballs for installation testing. The filter excludes the private workspace root.
   - Inspect the packed `package.json` files to verify that internal dependencies are ordinary version ranges, not `workspace:` references.
   - Install them into a clean temporary project and import every package.
   - Run the `nqp` CLI.
   - Run `pnpm --filter "@nqp/<package>" publish --dry-run --tag next --access public` per package in the release environment.
4. **Publish `1.0.0-beta.0` with `--tag next`.** Create one GitHub release per package, in publish order (for example `core-v1.0.0-beta.0` first). Smoke-test installing each from the registry in a clean project.
5. **Gate for `latest`.** Add a mutation counterpart to the live-PostgreSQL integration test (`NQP_PG_INTEGRATION=1`) and run it against a real database, including a real connection pool. Also test the Prisma adapter against a real `PrismaClient`.
6. **Promote** each package to `1.0.0` on `latest` with its own release, and publish the client in its final form.

Use pnpm, not `npm pack` or `npm publish`, to package workspace manifests: pnpm rewrites `workspace:` dependencies in the archive. The packages' `files` entries include `dist`, README and license; their `prepack` scripts build the package. Check source maps and generated files in the archives before release.

An npm mistake is hard to undo: `npm unpublish` is limited after 72 hours, and the usual fix is a new version plus `npm deprecate`. That is why steps 3 and 5 come before `latest`.

## Client packages

`@nqp/ts-core` duplicates much of `@nqp/core` (types, validation, builders; it also uses query version `0.1`). Two "core" packages is the biggest naming problem, and npm names are effectively permanent.

Recommendation: publish the server packages first. Then decide whether the client should depend on `@nqp/core` and be published as `@nqp/client`, retiring `ts-core`. If it is published as is, treat it as `0.x` / `next` and plan to deprecate `ts-core` later.

## Open questions

- Is the GitHub repository `nexus-query-protocol/NQPJS` public? (Required for provenance.)
- Publish the client as `@nqp/ts-*` now, or consolidate onto `@nqp/core` first?
- Confirm the tag format `<package-dir>-v<version>`, and whether Changesets is still wanted for changelogs now that releases are per package.

## Who does what

The CI release workflow performs all publishing, authenticating with the `NPM_TOKEN_NQPJS` secret of the `npm-publish` environment. Trusted publishing (OIDC) can replace the token later, but it is configured per package on npm after the package exists.
