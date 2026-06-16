# PRD: Company Context MCP

## Problem Statement

Coding agents need reliable company context before they can safely build, change, or review production software. Important knowledge such as coding standards, deployment process, service designs, service maps, and domain-specific rules exists across Git-authored docs, Confluence pages, and Datadog Service Catalog, but agents do not have a consistent, discoverable, trusted way to access it.

Generic document search is not enough for the most valuable workflows. Agents need first-class MCP tools that encode company concepts, use strict company vocabulary, and return the exact curated documents expected for a task. The system must avoid creating extra documentation work for teams, avoid rewriting existing docs into new summaries, and stay read-only.

## Solution

Build a remote MCP server that acts as a read-only company context gateway for coding agents.

The system will publish a normalized Markdown corpus from approved upstream sources, including Git-authored docs, explicitly configured Confluence pages, and generated service-map documents from a Datadog Service Catalog snapshot. The MCP server will read the published corpus from S3, cache it, expose every published document as an MCP resource, and register first-class MCP tools from one manifest per tool.

The v1 tool catalog will include:

- `get_coding_standards({ stack })`
- `get_deployment_process({ service })`
- `get_service_design({ service })`
- `get_service_map({ service })`
- `get_suspensions_context({ sport })`

Manifest-defined tools will return whole Markdown documents only, by stable `doc_id`, as separate structured document blocks. They will not synthesize answers, summarize content, follow links automatically, select sections, or run vector search. Each curated tool response must fit within a publish-time token budget; over-budget packs do not publish as valid active tools.

Semantic search is planned for v1.1. It should index every published document, return chunk text plus `doc_id`, score, and metadata, and support optional metadata filters such as service, stack, or topic.

## User Stories

1. As a coding agent, I want to discover company context tools through MCP tool discovery, so that I can call the right tool without being manually taught the catalog.
2. As a coding agent, I want `get_coding_standards` to accept a strict `stack`, so that I can retrieve the relevant standards before writing code.
3. As a coding agent, I want `get_deployment_process` to accept a strict `service`, so that I can understand how a service is deployed before changing it.
4. As a coding agent, I want `get_service_design` to accept a strict `service`, so that I can read the authored service design before modifying behavior.
5. As a coding agent, I want `get_service_map` to accept a strict `service`, so that I can understand owners, dependencies, runbooks, dashboards, and operational links.
6. As a coding agent, I want `get_suspensions_context` to accept strict `sport` values, so that I receive the correct sport-specific suspension context.
7. As a coding agent, I want invalid parameter values to fail clearly, so that I learn the company vocabulary instead of guessing.
8. As a coding agent, I want tool results returned as separate document blocks, so that provenance remains clear.
9. As a coding agent, I want document frontmatter stripped from returned content, so that I receive clean Markdown plus structured metadata.
10. As a coding agent, I want each returned document to include `doc_id`, title, source URL or resource link, and timestamps, so that I can cite and inspect sources.
11. As a coding agent, I want full corpus documents exposed as MCP resources, so that I can fetch a known document directly.
12. As a coding agent, I want `get_company_doc(doc_id)` to retrieve any published document, so that search results and resource references are drillable.
13. As a coding agent, I want curated tools to return complete selected documents rather than truncated partial output, so that crucial context is not silently omitted.
14. As a coding agent, I want over-budget curated context to fail publication rather than fail at runtime, so that active tools remain reliable.
15. As a developer, I want company docs authored and reviewed in Git where possible, so that changes have review history and ownership.
16. As a developer, I want specific Confluence pages imported during publish, so that existing authoritative pages can be reused without live runtime dependency.
17. As a developer, I want Confluence pages converted to normalized Markdown during publish, so that runtime reads a stable corpus.
18. As a developer, I want Datadog Service Catalog data snapshotted into generated service-map documents, so that service maps are not maintained twice.
19. As a developer, I want generated Datadog service-map documents written only to S3, so that Git does not accumulate noisy generated diffs.
20. As a docs owner, I want manifests to reference documents by stable `doc_id`, so that files and source URLs can move without breaking tools.
21. As a docs owner, I want every authored or imported document to require a title and `doc_id`, so that the corpus has stable identity.
22. As a docs owner, I want publish validation to fail on duplicate or missing `doc_id`s, so that manifests cannot point at ambiguous content.
23. As a docs owner, I want one manifest per context tool, so that each tool has a focused curation surface.
24. As a docs owner, I want manifests to include whole documents only in v1, so that teams do not need MCP-specific Markdown markers.
25. As a docs owner, I want manifests to list every returned document explicitly, so that tool output is predictable.
26. As a platform owner, I want the MCP to load manifests at startup or refresh time and register first-class tools, so that manifest-defined tools are auto-discoverable.
27. As a platform owner, I want invalid manifests skipped without taking down the entire MCP server, so that one broken tool does not block all context access.
28. As a platform owner, I want the MCP to keep serving the last known good active corpus where possible, so that transient publish or S3 failures do not break agents.
29. As a platform owner, I want the MCP to cache manifests and documents in memory for v1, so that tool calls are fast and resilient.
30. As a platform owner, I want a simple build-info artifact with publish time, source revision, and importer versions, so that published state is debuggable.
31. As a security owner, I want the remote MCP protected by Keycloak JWT validation, so that only approved users and service accounts can connect.
32. As a security owner, I want all authenticated users and service accounts to see the same v1 corpus, so that document-level authorization stays out of scope.
33. As an operations owner, I want metadata-only audit logs for tool and resource calls, so that usage and failures are observable without logging document bodies.
34. As an operations owner, I want audit logs to include caller, tool/resource, arguments where safe, returned `doc_id`s, corpus build info, latency, and errors, so that adoption and quality issues are visible.
35. As a platform owner, I want the publish pipeline to run on merge to main and manually on demand, so that Git changes and Confluence refreshes can both publish.
36. As a platform owner, I want the S3 corpus overwritten in place for v1, so that release management stays simple.
37. As a product owner, I want a v1 demo where an agent discovers the five tools and retrieves curated suspension and service-map context, so that the system proves value quickly.
38. As a product owner, I want semantic search deferred to v1.1, so that v1 can ship useful explicit context tools sooner.
39. As a future coding agent, I want semantic search to return matching chunks, scores, `doc_id`s, and metadata, so that fuzzy discovery is useful without extra calls.
40. As a future coding agent, I want semantic search filters, so that results can be constrained by known context such as service or stack.

## Implementation Decisions

- The primary user is coding agents. Human developers are secondary beneficiaries.
- The system is a read-only projection of company knowledge. It does not author, edit, or approve knowledge.
- Git-authored docs are authoritative for engineering-critical knowledge. Confluence can be imported as an upstream source. When Git-authored docs and Confluence conflict, Git-authored docs should win and conflicts should be surfaced.
- Runtime does not query Confluence or Datadog live. All upstream sources are normalized during publish.
- Confluence imports are explicitly configured page selections, not broad space crawls.
- Datadog Service Catalog is the source of truth for service-map source data. The publish pipeline snapshots it and writes generated service-map Markdown into S3.
- Generated service-map documents are runtime artifacts in S3, not committed generated files.
- Authored/imported documents require explicit `doc_id` and title. Generated service-map document IDs are deterministic from service name.
- Manifests reference documents by `doc_id` only.
- v1 supports whole-document includes only. Section selection, heading selection, anchors, and link-following are out of scope.
- One manifest exists per context tool. Variants for a parameterized tool live inside that tool manifest.
- Manifest-defined tool names must follow `get_<topic>_context` for domain context tools or approved stable names for the five starter tools.
- Common parameter vocabularies are strict enums. Invalid values return validation errors rather than fuzzy matches.
- `get_service_design`, `get_deployment_process`, and `get_service_map` use one `service` parameter. `get_coding_standards` uses `stack`. `get_suspensions_context` uses `sport`.
- The MCP server loads the published manifest catalog, validates manifests, and registers manifest-defined tools as first-class MCP tools.
- Tool output is structured and preserves separate document blocks. Each block includes metadata and clean Markdown body content.
- Frontmatter is not returned in document bodies. Metadata is returned separately.
- All published documents are addressable through MCP resources and by `get_company_doc(doc_id)`.
- Curated tool responses must fit within a publish-time token budget. The system does not truncate curated tool output at runtime.
- If a pack exceeds its token budget, that pack does not become active. Other valid packs can still publish.
- Invalid manifests should be skipped or held back without preventing valid tools from being served.
- Runtime reads a published S3 corpus and caches it in memory for v1.
- The v1 corpus is overwritten in place. A lightweight build-info artifact records publish metadata.
- The remote MCP is the production deployment model. Local stdio is only for development.
- The MCP validates Keycloak JWTs directly because there is no standard authenticated gateway.
- Individual users and service accounts are both supported. Identity is used for audit logs, not document filtering.
- All authenticated callers see the same corpus in v1.
- Semantic search is v1.1. It should be additive and independent of explicit context tools.
- Technology choices remain undecided and must be recorded separately before implementation.

## Testing Decisions

- Tests should exercise external behavior at the highest practical seam rather than internal implementation details.
- Publish pipeline tests should validate that source inputs produce a normalized corpus with stable document metadata, unique `doc_id`s, stripped frontmatter, and generated service-map documents.
- Manifest validation tests should cover name conventions, unknown `doc_id`s, duplicate `doc_id`s, strict enum parameters, missing variants, invalid includes, and token-budget failures.
- Tool catalog tests should verify that valid manifests become first-class MCP tools with correct descriptions and input schemas.
- Tool invocation tests should verify parameter validation, whole-document assembly, separate document blocks, metadata presence, and no silent truncation.
- Resource tests should verify that every published document is addressable as a resource and retrievable by `doc_id`.
- Confluence adapter tests should use fixture page exports and verify normalized Markdown plus source metadata without depending on live Confluence.
- Datadog adapter tests should use fixture service catalog snapshots and verify generated service-map documents.
- Auth tests should verify Keycloak JWT validation for user and service-account tokens, rejected invalid tokens, and extracted audit identity.
- Audit logging tests should verify metadata-only logs for tool calls, resource reads, validation errors, and runtime failures.
- Cache tests should verify startup load, refresh or restart behavior, and continued serving from cache when backing storage is temporarily unavailable.
- Acceptance tests should run through the v1 demo: connect an agent client, discover the five tools, call `get_suspensions_context` with a valid sport, call `get_service_map` with a valid service, fetch a returned document resource, and verify audit logs.
- The existing CI is a template stub. Once a technology stack is chosen, the test command must be wired into the existing CI entry point and emit a JUnit-compatible report.

## Out of Scope

- Editing or authoring company knowledge through MCP.
- Runtime live reads from Confluence or Datadog.
- Document-level access control or per-user filtering.
- Broad Confluence space crawling.
- Vector or semantic search in v1.
- Synthesized answers or summaries from the MCP.
- Agent briefs as a new documentation layer.
- Section-level includes in v1.
- Automatic link expansion.
- Runtime truncation of curated tool output.
- Versioned S3 release snapshots and rollback tooling.
- Hot reload through MCP tool-list change notifications.
- Tool behavior that calculates business decisions, calls production APIs, creates tickets, or mutates external systems.
- Final technology/runtime selection.

## Further Notes

- The v1 value proposition is explicit, auto-discoverable, company-specific context tools backed by curated document selections.
- The custom implementation is justified by the manifest-defined tool surface, strict company vocabulary, provenance, publish validation, and Datadog/Confluence/Git projection model.
- The v1.1 semantic search path should index every published document and support metadata filters. It should remain secondary to explicit tools.
- The smallest successful demo is an agent auto-discovering the five tools, retrieving the exact curated football suspensions context, retrieving a generated service map from the Datadog snapshot, drilling into a returned document resource, and producing audit logs for all calls.
