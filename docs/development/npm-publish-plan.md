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
- No CI.

**Client repo**

- The tarballs contain `src` but no `dist` (the repo `.gitignore` excludes it and there is no `files` field), so they would be broken. Add `"files": ["dist"]` and a `prepack` build.

## Rollout

1. **Prepare.** Fix the blockers above: metadata, shebang, brand check, tarball contents, READMEs and Changesets config. Maintain lockstep versions and verify the resulting internal version ranges, especially for prereleases.
2. **CI.** Install with `pnpm install --frozen-lockfile`, then build, test and run `pnpm run conformance` on every push and pull request. A separate release workflow publishes with provenance.
3. **Verify the tarballs.**
   - Build, then run `pnpm --filter "@nqp/*" -r pack --dry-run` to inspect all seven package contents. Omit `--dry-run` to create tarballs for installation testing. The filter excludes the private workspace root.
   - Inspect the packed `package.json` files to verify that internal dependencies are ordinary version ranges, not `workspace:` references.
   - Install them into a clean temporary project and import every package.
   - Run the `nqp` CLI.
   - Run `pnpm -r publish --dry-run --tag next --access public` in the release environment.
4. **Publish `1.0.0-beta.0` with `--tag next`.** Smoke-test installing it from the registry in a clean project.
5. **Gate for `latest`.** Add a mutation counterpart to the live-PostgreSQL integration test (`NQP_PG_INTEGRATION=1`) and run it against a real database, including a real connection pool. Also test the Prisma adapter against a real `PrismaClient`.
6. **Promote** to `1.0.0` on `latest` and publish the client in its final form.

Use pnpm, not `npm pack` or `npm publish`, to package workspace manifests: pnpm rewrites `workspace:` dependencies in the archive. The packages' `files` entries include `dist`, README and license; their `prepack` scripts build the package. Check source maps and generated files in the archives before release.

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
