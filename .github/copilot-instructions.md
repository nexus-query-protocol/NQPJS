# NQP repository instructions

## Purpose and architecture

NQP is a framework-agnostic, TypeScript implementation of a JSON query protocol. Preserve protocol semantics across implementations; a provider limitation must not redefine the protocol.

- `packages/core` (`@nqp/core`): protocol types, validation, expressions and builders; no HTTP framework, database driver or provider dependency.
- `packages/node` (`@nqp/node`): runtime contracts, orchestration, security and planning; no HTTP framework or SQL implementation.
- `packages/postgresql` (`@nqp/postgresql`): PostgreSQL translation and identifier validation, independent of the database driver.
- `packages/pg` and `packages/prisma`: execution adapters using the shared PostgreSQL translator.
- `packages/fastify`: HTTP adapter; keep framework concerns out of core and runtime.
- `packages/cli`: command-line interface using protocol functionality.

Prefer existing contracts and extension points over new abstractions. Keep dependencies directed toward the protocol and runtime, not from them to adapters. Preserve public exports and compatibility unless a breaking change is explicitly approved. Follow the [architecture overview](../docs/architecture/overview.md).

## Change workflow

1. **Understand:** identify the affected behavior, package boundaries and relevant specification, code, tests and documentation. Search for existing solutions first. Clarify ambiguity or breaking changes before implementation.
2. **Design:** place behavior in the appropriate layer; consider protocol versions, capabilities, public APIs, adapters, security and backwards compatibility. For cross-layer or significant changes, record the decision and trade-offs in `docs/architecture/`; for a planned feature, record scope and status in `docs/development/`. Do not create planning documents for routine fixes.
3. **Branch and implement:** before adding, changing or fixing a feature, create a separate local feature branch from the agreed base, then make the smallest cohesive change. Follow the branch safeguards below, existing TypeScript and ESM conventions, reuse shared logic, and update directly affected callers. Do not mix unrelated refactoring or dependency upgrades into the change. Surface errors explicitly; do not silently bypass validation or return success-shaped fallbacks.
4. **Verify:** add focused regression or feature tests for changed behavior and edge cases. Verify affected packages and dependents; for protocol changes update applicable schemas, version-specific rules and conformance fixtures together. Run conformance when protocol behavior is affected. Report failures, skipped checks and unverified assumptions; do not claim a check passed if it was not run.
5. **Document and deliver:** update the relevant documentation and links, note compatibility or operational impact, and summarize the change and verification. With authorization, push the feature branch and open a pull request targeting `main`; use review and CI when available. Do not assume a CI pipeline or release automation already exists.

## Git and pull requests

- Never push directly to `main`. For each feature, change or fix, create a separate local branch; after explicit authorization, push that branch and create a pull request to `main`. Do not merge without explicit authorization.
- Before branching, inspect the current branch, worktree and local `main` against the remote `main`; refresh remote information when appropriate. Alert the user if there are staged, unstaged or untracked changes while on `main`, or if local and remote `main` differ. Stop and ask how to proceed; never silently carry, commit, discard, stash or transfer unrelated work.
- Recheck remote `main` before pushing or opening the pull request. If it changed during the work, alert the user and obtain their decision before proceeding; do not reset, rebase or merge automatically. If remote state cannot be verified, report that limitation and ask how to proceed.
- Obtain explicit authorization before committing, pushing, or creating a pull request. Confirm the branch, destination and intended changes; if authorization or access is unavailable, leave the work in its current state and report next steps.

## Security and protocol invariants

- Treat queries, mutations, resource names and AI-generated input as untrusted. Preserve server-side validation, authorization, policy and cost/complexity checks before execution, and reject unsupported capabilities explicitly.
- Authentication is the hosting application's responsibility; preserve the library's authorization hooks rather than forcing a particular authentication framework. Enforce tenant isolation on the server when applicable, not solely through client filters.
- Use parameterized SQL for values and existing identifier validation/quoting and source allow-list mechanisms. Preserve mutation safety, including explicit opt-in and safeguards against unfiltered writes.
- Do not leak credentials, raw database errors or sensitive data. Apply least privilege and avoid weakening security defaults for convenience.
- Keep protocol versions and negotiation distinct from npm package versions. Consult [versioning](../specification/v1.0/versioning.md), the relevant schemas and [conformance](../conformance/README.md); the existing v0.1 vectors are compatibility coverage, not a complete v1 suite.

## Documentation

- Keep the root [README](../README.md) a concise entry point with links, not a tutorial or examples.
- Put library usage and how-to guides in [docs/tutorials](../docs/tutorials/README.md); link new tutorials from its index and follow its numbering.
- Put design and package-boundary explanations in [docs/architecture](../docs/architecture/overview.md), and mutation design specifications in [docs/architecture/specifications](../docs/architecture/specifications/mutations.md).
- Put feature plans, implementation notes, historical phases and release plans in `docs/development/`. Label plans and historical notes clearly; do not treat them as implemented behavior.
- Language-neutral protocol contracts and schemas live in [specification/](../specification/); shared compatibility fixtures live in [conformance/](../conformance/). Keep these and the relevant implementation and docs consistent when changing protocol behavior. If sources conflict, investigate and call out the discrepancy rather than silently choosing one.
- Write for the intended audience in plain language; use relative links, existing terminology, accurate status and runnable examples. Update links when moving files. Avoid duplicating a source of truth.

## Build, test and release

- Use the pnpm version pinned in `package.json` and the committed `pnpm-lock.yaml`. After dependency changes, update the lockfile; use `pnpm install --frozen-lockfile` for reproducible installs. Do not install dependencies unnecessarily.
- Build and test a focused package and its build dependencies with `pnpm --filter "@nqp/<package>..." run build` followed by `pnpm --filter "@nqp/<package>" test`, substituting the actual package name. Existing tests use Node's `node:test`; do not introduce a new framework without a task-specific need.
- Use `pnpm run build`, `pnpm test`, and `pnpm run conformance` for broader verification. `pnpm run release:check` also performs package dry runs. Run the smallest checks that cover the change, escalating for cross-package, protocol or release changes.
- Keep internal workspace dependencies using `workspace:^` where appropriate. Use pnpm to pack or publish so workspace references are rewritten; inspect tarballs and follow the [publish plan](../docs/development/npm-publish-plan.md). Never publish, push, change release versions or run destructive operations without authorization.
- Treat live database integration and registry publishing as external operations: use only explicitly configured test resources, never assume skipped integration tests passed, and never expose secrets in logs or commits.

## Efficient use of code and AI resources

- Read only relevant files and bounded sections; batch independent lookups and avoid repeated searches. Delegate only when a distinct task needs separate context; do not require multiple agents or reviews for every change.
- Prefer the simplest correct implementation and existing tools. Avoid speculative features, unnecessary abstractions, generated boilerplate, broad rewrites and tests that merely restate implementation details.
- Spend effort on correctness and risk, not token savings at the expense of verification. Keep explanations, plans and final reports concise, with actionable findings and exact evidence.