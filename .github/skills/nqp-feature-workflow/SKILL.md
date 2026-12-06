---
name: nqp-feature-workflow
description: Guide an NQP feature, change, or fix from discussion through release preparation. Use when explicitly requested or when the user asks for this guided workflow.
argument-hint: "[feature, change, or bug description]"
---

# NQP feature workflow

Follow the [repository instructions](../../copilot-instructions.md) and the stages below in order. Use the user's supplied description if present; otherwise ask what they want to add, change or fix. Do not start implementation until the user approves the plan.

## 1. Understand and discuss

- Inspect the relevant implementation, tests, [architecture](../../../docs/architecture/overview.md), protocol specifications and documentation before deciding on an approach.
- Ask focused follow-up questions about missing requirements, expected behavior, edge cases, compatibility and acceptance criteria. Wait for answers rather than assuming consequential choices.
- Summarize the problem and proposed solution. Explain a better alternative and its trade-offs if one exists. Discuss and refine the approach with the user; obtain agreement before planning.

## 2. Plan and approve

Present a concise implementation plan covering affected packages and boundaries, behavior and compatibility, security, tests and conformance, documentation, and release impact. Identify open decisions and risks. Consider [protocol versioning](../../../specification/v1.0/versioning.md) separately from npm package versions.

Ask the user to approve the plan and wait. If they request changes, revise it and obtain approval before implementing. Record significant architecture decisions or feature plans only as required by the repository instructions.

## 3. Implement and verify

- Before implementation, inspect the current branch and worktree, and compare local `main` with remote `main`. Alert the user and stop for their decision if there are staged, unstaged or untracked changes on `main`, or if local and remote `main` differ. Preserve existing work; do not silently move, stash, commit or discard it.
- Create a separate local feature branch from the agreed base before changing files. If the remote state cannot be checked, report the limitation and ask how to proceed. If `main` changes later, alert the user and ask before integrating; do not automatically reset, rebase or merge.
- Make the smallest cohesive change consistent with the approved plan. Preserve existing work and public APIs unless a breaking change was explicitly approved.
- Add focused tests and update directly affected documentation. For protocol changes, keep the relevant versioned schemas, implementation and [conformance fixtures](../../../conformance/README.md) consistent.
- Use the pinned pnpm version and run the relevant package builds and tests; include conformance and broader checks where required. Report failures, skipped tests and unverified assumptions. Stop and resolve blockers before proceeding.
- Assess affected npm packages and the appropriate release version and tag against the [publish plan](../../../docs/development/npm-publish-plan.md). The plan is not proof that Changesets or CI is configured. Propose version changes only when appropriate; obtain explicit approval before changing any release version. Update internal dependencies and the lockfile as needed.

## 4. Prepare delivery

- Review the resulting diff and checks, excluding unrelated user changes. Describe the intended commit, feature branch and pull request to `main`.
- Recheck remote `main` before pushing or opening the pull request. If it changed or cannot be verified, alert the user and wait for their decision.
- Obtain explicit authorization before committing, separately before pushing the feature branch, and separately before opening a pull request targeting `main`. Never push directly to `main` or merge without explicit authorization. If a step is declined or unavailable, leave the work in its current state and report what remains.
- Prepare, but do not publish, the approved release: run appropriate release checks, inspect pnpm-packed manifests and contents, and report any outstanding release-plan blockers. Do not claim readiness when checks or prerequisites are missing.

## 5. Confirm and release

Summarize what changed, verification results, release readiness and any remaining blockers. Ask whether the solution satisfies the user's problem and whether they want to publish to npm. Wait for their answers.

Publish only after the user confirms satisfaction and explicitly authorizes publication of the specific packages, versions, registry and dist-tag. Verify release prerequisites and credentials without exposing secrets; do not publish if blockers remain. Follow the publish plan, verify the registry result and report the outcome. If publication is declined or blocked, do not publish; explain the remaining steps.
