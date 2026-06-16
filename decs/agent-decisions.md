# Agent Decisions

## 2026-06-16

- For issue #2, use a single TypeScript package with ES modules, Vitest, and a public `src/index.ts` entrypoint. This follows `docs/tech-stack.md` and keeps later publish/runtime slices inside one in-process bounded context.
- Use `scripts/test.sh` as the canonical CI entrypoint and have Vitest emit `reports/junit.xml` for the existing GitHub test reporter.
- For issue #3, model the `Root Corpus Index` as the explicit activation artifact with stable references to build information, document catalog, tool catalog, validation report, and document artifacts. Runtime loaders should follow those references rather than discover arbitrary objects.
- Hold back every source record involved in a duplicate Document Identity collision. This keeps active lookup by `doc_id` unambiguous instead of picking a winner.
- For issue #4, expose Published Documents through MCP-shaped resource and tool methods that return document blocks with metadata plus clean Markdown bodies. Runtime errors use typed exceptions so HTTP, stdio, and tests can map failures consistently later.
- For issue #5, keep the v1 Tool Manifest contract to exactly one required Strict Enum Parameter and whole-document variants. Runtime validates arguments before lookup and returns `ContextBundle` objects with separate document blocks, `outputMode: "whole_documents"`, and `truncated: false`.
- For issue #6, treat invalid manifest shape and enum coverage as whole-tool holdbacks, but treat missing dependencies and Token Budget failures as Variant holdbacks when other Variants remain valid. Runtime status exposes all diagnostics and held-back artifacts without making held-back tools or variants callable.
- For issue #7, make Git-authored Markdown ingestion a fixture/local adapter that parses supplied Markdown content with gray-matter. It emits Source Records with `git:<path>` source IDs and preserves Git path/source URL provenance while keeping runtime independent of live Git reads.
- For issue #8, make Confluence ingestion an explicit page-selection adapter over fixture exports. The adapter imports only configured page IDs, preserves page ID/URL/export metadata, and provides no broad crawl or live runtime Confluence path.
- For issue #9, derive Generated Service Map Document identities as `service-map.<canonical-service>`, where the canonical service identity is lower-case hyphenated service text. Generated service-map documents are Source Records for the published snapshot, not authored files committed under docs.
- For issue #10, represent the five v1 starter Context Tools as fixture Tool Manifests compiled by the normal publish path, not as runtime hard-coding. This keeps discovery and invocation behavior identical to future authored manifests.
- For issue #11, introduce a `PublishedCorpusStore` JSON-object abstraction with in-memory and S3-backed implementations. The publisher writes leaf artifacts first and `root-index.json` last; the loader follows only root-index references and can preserve the last known good snapshot on reload failure.
- For issue #12, make HTTP and stdio modes thin delivery adapters over the same `CompanyContextRuntime` loaded from a `PublishedCorpusStore`. They expose equivalent operations while leaving auth and audit as separate layers.
