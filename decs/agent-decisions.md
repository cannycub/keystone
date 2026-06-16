# Agent Decisions

## 2026-06-16

- For issue #2, use a single TypeScript package with ES modules, Vitest, and a public `src/index.ts` entrypoint. This follows `docs/tech-stack.md` and keeps later publish/runtime slices inside one in-process bounded context.
- Use `scripts/test.sh` as the canonical CI entrypoint and have Vitest emit `reports/junit.xml` for the existing GitHub test reporter.
