# Copilot workflow for NQP contributors

This guide explains the repository's AI customizations for feature work. They guide the assistant; they do not replace review or guarantee that a step was performed.

## What each customization does

- [Repository instructions](../../.github/copilot-instructions.md) supply the shared architecture, security, documentation and verification rules.
- The [feature workflow skill](../../.github/skills/nqp-feature-workflow/SKILL.md) guides discussion, planning, implementation and release preparation. It is the source of truth for the workflow.
- The [feature prompt](../../.github/prompts/nqp-feature.prompt.md) invokes that same workflow in a Local-harness chat.
- [Custom agents](../../.github/agents/) provide specialist perspectives. Use one when its expertise is useful; the workflow does not require every agent.

## Start a feature, change or fix

1. Open the repository root in VS Code and start a new chat. Select the **Copilot** harness.
2. Type `/nqp-feature-workflow` and select the skill, then describe the requested change. For example: `/nqp-feature-workflow Add a query validation rule`.
3. Answer follow-up questions and discuss the proposed approach. Review and explicitly approve the implementation plan before work begins.
4. The assistant checks the worktree and `main`, then creates a separate local feature branch before implementation. If `main` has uncommitted changes or differs from remote `main`, it alerts you and waits for your decision; it must not silently move or discard your work.
5. Review the changes, tests and remaining risks. Separately authorize any package version change, commit, feature-branch push and pull request targeting `main`. The assistant must never push directly to `main` or merge without explicit authorization.
6. Confirm whether the solution satisfies the problem. Publication requires a separate explicit authorization identifying packages, versions, registry and dist-tag; unresolved release blockers must be addressed first.

The skill can also be requested by name in chat. Check **Chat: Open Customizations** > **Skills** to confirm that the workspace skill is discovered. If it is missing, verify that the repository root is open, the Copilot harness is selected, and the skill is enabled; start a fresh chat after changes. See [VS Code's skill guide](https://code.visualstudio.com/docs/agent-customization/agent-skills) for current discovery details.

## Use specialist agents

Select an agent from the chat's **Agent** dropdown, or ask the assistant to delegate a bounded task when subagents are available in the selected harness. Agents and skills can be combined: select the relevant agent and invoke `/nqp-feature-workflow`, or request targeted specialist help during the workflow. Delegation is not automatic or guaranteed; inspect the result and tool activity.

| Agent | When useful |
|---|---|
| [nodejs-expert](../../.github/agents/nodejs-expert.md) | TypeScript implementation and debugging |
| [software-architect](../../.github/agents/software-architect.agent.md) | Package boundaries, protocol design and compatibility |
| [system-designer](../../.github/agents/system-designer.agent.md) | Integration and deployment trade-offs |
| [security-engineer](../../.github/agents/security-engineer.agent.md) | Query, mutation and provider security |
| [testing-engineer](../../.github/agents/testing-engineer.agent.md) | Regression, integration and conformance tests |
| [technical-writer](../../.github/agents/technical-writer.agent.md) | Documentation and accuracy |

Use **Chat: Open Customizations** > **Agents** to check discovery. Consult [VS Code's custom agent guide](https://code.visualstudio.com/docs/agent-customization/custom-agents) for selection and harness support.

## Local-harness prompt

The `/nqp-feature` prompt is an alternative entry point for **Local** harness sessions: select Local, type `/nqp-feature` and provide a description. It references the same skill instructions. The prompt specifies the default agent; use the Agent dropdown or request a specialist separately if needed.

VS Code documents prompt files as Local-harness-only and the Local harness as deprecated, with removal planned for February 2027. Prefer the skill in Copilot sessions. Check the [prompt-file guide](https://code.visualstudio.com/docs/agent-customization/prompt-files) for current support.

If a customization does not appear or its behavior is unexpected, start a fresh session with the correct harness, check **Chat: Open Customizations**, and review the agent's output and tool activity. Do not treat skipped tests, an unpushed commit or a dry run as a completed release.
