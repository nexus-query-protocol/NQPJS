# npm Publish Plan — `@nqp` packages

**Status:** plan, nothing published yet. The `nqp` npm organization exists and owns the `@nqp` scope, so the package names are reserved and there is no need to rush.

## Scope

| Repo | Packages |
|------|----------|
| `NQPJS` (this repo) | `@nqp/core`, `@nqp/node`, `@nqp/postgresql`, `@nqp/pg`, `@nqp/prisma`, `@nqp/fastify`, `@nqp/cli` |
| `nqp-client` (separate repo, local only) | `@nqp/ts-core`, `@nqp/ts-client`. Held back; see [Client packages](#client-packages) |

## Decisions

| Topic | Decision | Why |
|-------|----------|-----|
| Version and tag | First release `1.0.0-beta.0` under the `next` dist-tag; promote to `1.0.0` on `latest` after the gate in step 5 | The mutation paths are verified only against fakes and PGlite, never a real PostgreSQL, pool or Prisma client. `1.0.0` on `latest` is a semver promise |
| Versioning | Lockstep versions for the seven server packages, managed with Changesets (`fixed` group) | No hand-bumping of seven packages; changelogs; publish in dependency order |
| Internal dependencies | Replace exact `1.0.0` pins with `^` ranges; replace `workspace:*` in `cli` | Exact pins cause duplicate installs once one package is patched; npm cannot install or publish `workspace:*` |
| Error identity | Replace `instanceof NqpProtocolError` in `pg`, `prisma` and `fastify` with a `Symbol.for(...)` brand check | With two copies of `@nqp/node`, `instanceof` fails and every mapped error silently becomes a 500 |
| Module format | ESM-only, `engines.node >=20`, stated in each README | Everything is already ESM |
| Access and security | `publishConfig.access: "public"`, 2FA enforced on the org, releases from CI only with `--provenance`, prefer npm trusted publishing (OIDC) over a long-lived token | Provenance needs a public GitHub repo and a matching `repository` field |

## Blockers to fix before the first publish

**Server repo**

- `packages/cli` depends on `@nqp/core` as `workspace:*` (npm cannot install or publish it).
- The CLI entry (`packages/cli/src/index.ts`) has no `#!/usr/bin/env node`, so the `nqp` command fails on macOS and Linux.
- No package has `repository` (with `directory`), `homepage`, `bugs`, `engines` or `publishConfig`.
- `deprecated_index.*` is shipped in six tarballs (unreachable through `exports`, but dead weight). Source maps point at `src` files that are not shipped: exclude the former and drop or embed the latter.
- `packages/pg/README.md` and `packages/prisma/README.md` are internal file-layout notes; rewrite them as user documentation (install, usage, ESM-only, peer dependencies).
- `npm run build` fails on a fresh checkout because `cli` builds before `core`; the root build must build `core` first.
- No CI.

**Client repo**

- The tarballs contain `src` but no `dist` (the repo `.gitignore` excludes it and there is no `files` field), so they would be broken. Add `"files": ["dist"]` and a `prepack` build.

## Rollout

1. **Prepare.** One commit with the fixes above: metadata, `cli` dependency, shebang, `^` ranges, brand check, tarball contents, READMEs, root build order, Changesets config.
2. **CI.** Workflow that builds, tests and runs `npm run conformance` on every push and pull request. A separate release workflow publishes with provenance.
3. **Verify the tarballs.**
   - `npm pack` all seven.
   - Install them into a clean temporary project and import every package.
   - Run the `nqp` CLI.
   - Run `npm publish --dry-run`.
4. **Publish `1.0.0-beta.0` with `--tag next`.** Smoke-test installing it from the registry in a clean project.
5. **Gate for `latest`.** Add a mutation counterpart to the live-PostgreSQL integration test (`NQP_PG_INTEGRATION=1`) and run it against a real database, including a real connection pool. Also test the Prisma adapter against a real `PrismaClient`.
6. **Promote** to `1.0.0` on `latest` and publish the client in its final form.

An npm mistake is hard to undo: `npm unpublish` is limited after 72 hours, and the usual fix is a new version plus `npm deprecate`. That is why steps 3 and 5 come before `latest`.

## Client packages

`@nqp/ts-core` duplicates much of `@nqp/core` (types, validation, builders; it also uses query version `0.1`). Two "core" packages is the biggest naming problem, and npm names are effectively permanent.

Recommendation: publish the server packages first. Then decide whether the client should depend on `@nqp/core` and be published as `@nqp/client`, retiring `ts-core`. If it is published as is, treat it as `0.x` / `next` and plan to deprecate `ts-core` later.

## Open questions

- Is the GitHub repository `nexus-query-protocol/NQPJS` public? (Required for provenance.)
- Publish the client as `@nqp/ts-*` now, or consolidate onto `@nqp/core` first?
- Release trigger: pushing a version tag, or merging the Changesets "version packages" pull request?

## Who does what

The first publish and any token or trusted-publisher setup need your npm account: run `npm login` (or approve the CI token). `npm whoami` currently reports not logged in.
