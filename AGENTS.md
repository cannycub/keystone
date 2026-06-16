## Engineering rules

These rules apply to every repo derived from this template. They override default behavior.

- **TDD always.** Use the `/tdd` skill (red-green-refactor) for all implementation work. Write the failing test first.
- **UI changes via frontend-design.** When making any UI change, use the `/frontend-design:frontend-design` skill.
- **Tech choices come from `docs/tech-stack.md`.** Read `docs/tech-stack.md` for technology choices before introducing a dependency, framework, or tool. If the file does not exist, **ask the user** before making the choice — do not pick unilaterally.
- **CI first.** Every new project must start by building a CI pipeline that runs all tests on pull requests and on pushes to `main`. The template ships a tech-agnostic pipeline (`.github/workflows/ci.yml` + `scripts/test.sh`); wire it to your stack using `docs/agents/ci-recipes.md` (C#, TypeScript, Python, Rust).
- **Credit the agent in commits.** Every commit made by an agent must include a co-author trailer crediting the agent, e.g.:

  ```
  Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>
  ```

- **Never merge without explicit permission.** Do not merge any branch or PR unless the user has explicitly approved that specific merge. Approval to open a PR is not approval to merge.

## Agent skills

### Issue tracker

Issues and PRDs are tracked as GitHub issues via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default triage vocabulary (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `CONTEXT.md` + `docs/adr/` at the repo root. See `docs/agents/domain.md`.
