# Technical Design: Company Context MCP

> Derived from: GitHub issue #1, "PRD: Company Context MCP"

## Overview

The Company Context MCP is a read-only context gateway for coding agents. It projects reviewed company knowledge from upstream systems into a published corpus, then serves that corpus through first-class MCP tools and resources.

The design keeps the publish side responsible for normalization, validation, generated service-map documents, and manifest compilation. The runtime side is intentionally faithful: it loads a root-indexed corpus snapshot, caches it, registers active tools, exposes active resources, validates caller arguments, and returns published document blocks without rewriting, summarizing, link expansion, or truncation.

The system is a single bounded context: Company Context. Within it, the central aggregate is the Published Corpus Snapshot. Tool manifests, documents, service-map documents, validation diagnostics, and build information are all parts of that read model.

## Components

### Source Adapters

- **Responsibility**: Collect upstream context from Git-authored docs, explicitly configured Confluence pages, and Datadog Service Catalog snapshots.
- **Domain role**: Anti-corruption layer around upstream systems. Each adapter translates one external source into source records the Company Context domain can normalize.
- **Interface**: Exposes source collection operations for each upstream source. Inputs are source configuration and credentials. Outputs are source records with raw content, source identity, source timestamps, and provenance metadata. It hides authentication, pagination, remote API details, and source-specific formats.
- **Dependencies**: Git hosting or checked-out docs, Confluence API or export source, Datadog Service Catalog API, publish configuration.
- **Seam**: Tested at the adapter boundary with fixture inputs and recorded source responses. Existing seam is the publish pipeline entry point; the adapter boundary is a new internal seam.

### Document Normalizer

- **Responsibility**: Convert source records into normalized documents with stable identity, title, metadata, token count, and clean Markdown body.
- **Domain role**: Domain service that turns upstream source records into Published Documents.
- **Interface**: Accepts source records and emits normalized document candidates. For authored and imported documents, it requires explicit document identity and title. For generated service-map documents, it derives stable identity from canonical service identity. It hides Markdown conversion, frontmatter stripping, source metadata mapping, and token counting.
- **Dependencies**: Source Adapters, service-map generation rules, token counting policy.
- **Seam**: Tested with source fixtures and generated service-map fixtures. Assertions focus on document identity, title, clean body, metadata preservation, and token count behavior.

### Corpus Registry

- **Responsibility**: Own the complete set of normalized documents that may be published, enforce document identity rules, and provide document lookup by document identity.
- **Domain role**: Repository-like aggregate boundary for Published Documents inside a Corpus Build.
- **Interface**: Accepts normalized document candidates and produces an active document catalog plus validation diagnostics. It exposes document lookup by identity, resource descriptor projection, and document metadata projection. It hides duplicate detection, missing required metadata, content hash calculation, and active versus held-back document decisions.
- **Dependencies**: Document Normalizer, Publish Validator.
- **Seam**: Tested through publish validation scenarios: duplicate identities, missing titles, missing content, generated service-map identity stability, and resource projection.

### Context Tool Manifest Compiler

- **Responsibility**: Validate one manifest per context tool and compile valid manifests into active first-class MCP tool definitions.
- **Domain role**: Domain service that turns authored Tool Manifests into Manifest Retrieval Profiles.
- **Interface**: Accepts tool manifests and the Corpus Registry. Outputs an active tool catalog, inactive or held-back tool diagnostics, strict input contracts, and variant mappings from enum values to ordered document identities. It hides naming convention checks, enum validation, variant coverage, document dependency checks, and MCP tool-schema projection.
- **Dependencies**: Corpus Registry, Publish Validator, token budget policy.
- **Seam**: Tested with manifest fixtures. Assertions cover name conventions, allowed parameters, strict enum behavior, unknown document identities, missing variants, over-budget variants, and active tool catalog output.

### Context Pack Assembler

- **Responsibility**: Resolve a valid tool invocation into the ordered document blocks that the tool must return.
- **Domain role**: Application service for deterministic retrieval from a Manifest Retrieval Profile.
- **Interface**: Accepts a compiled tool identity and validated arguments. Outputs a context bundle containing tool metadata, selected variant, build identity, ordered document identities, and separate document blocks with clean Markdown body and metadata. It hides variant lookup, document retrieval, resource link attachment, and output shaping.
- **Dependencies**: Active tool catalog, Corpus Registry, Published Corpus Snapshot.
- **Seam**: Tested at the tool invocation boundary. Assertions cover valid calls, invalid enum values, missing arguments, extra arguments, output document order, document boundaries, metadata, and no runtime truncation.

### Publish Validator

- **Responsibility**: Decide which documents, manifests, and variants are active, held back, or invalid before publication.
- **Domain role**: Policy service for corpus quality gates.
- **Interface**: Accepts candidate documents, generated service-map documents, manifests, token budgets, and compiled variants. Outputs validation diagnostics, active artifact decisions, held-back artifact decisions, and publish-blocking failures. It hides validation ordering, severity classification, token-budget evaluation, and dependency diagnostics.
- **Dependencies**: Corpus Registry, Context Tool Manifest Compiler, token counting policy.
- **Seam**: Tested through publish pipeline acceptance scenarios. Assertions cover partial availability, held-back tools, over-budget variants, duplicate documents, unknown dependencies, and corrupt root-index prevention.

### Published Corpus Store

- **Responsibility**: Persist the active corpus read model to S3 and provide the runtime with one root-indexed activation artifact.
- **Domain role**: Repository for Published Corpus Snapshots.
- **Interface**: The publisher writes leaf artifacts first and a root corpus index last. The runtime loads the root index, then follows its catalog references. The root index is the activation point and contains schema version, build identity, build information reference, document catalog reference, tool catalog reference, validation report reference, and optional future index references. It hides S3 object layout, write ordering, hash verification, and in-place overwrite details.
- **Dependencies**: Publish Validator, Corpus Registry, Context Tool Manifest Compiler, S3.
- **Seam**: Tested with local or fake object storage at the published corpus boundary. Assertions cover root-index commit behavior, missing referenced artifacts, hash mismatch, schema version mismatch, and last-known-good behavior on reload.

### MCP Runtime

- **Responsibility**: Serve the active Published Corpus Snapshot through MCP tools and resources.
- **Domain role**: Application service and delivery adapter for MCP clients.
- **Interface**: Loads a Published Corpus Snapshot from the Published Corpus Store, builds an immutable in-memory cache, registers active manifest-defined tools as first-class MCP tools, lists document resources, reads resources, serves direct document lookup, and invokes context tools. It hides MCP protocol wiring, cache construction, runtime validation, resource URI mapping, and runtime status projection.
- **Dependencies**: Published Corpus Store, Context Pack Assembler, Auth Boundary, Audit Logger.
- **Seam**: Tested through MCP-level acceptance tests. Assertions cover tool discovery, resource listing, resource read, direct document lookup, context tool invocation, authentication failure, audit log emission, and serving from cache.

### Auth Boundary

- **Responsibility**: Authenticate individual users and service accounts before they access the remote MCP.
- **Domain role**: Infrastructure boundary around the Company Context application services.
- **Interface**: Accepts inbound remote MCP requests, validates Keycloak-issued tokens, and exposes caller identity to the runtime for audit logging. It hides JWKS retrieval, signature validation, issuer validation, audience validation, expiry validation, and service-account versus user identification.
- **Dependencies**: Keycloak, MCP Runtime.
- **Seam**: Tested with valid and invalid token fixtures. Assertions cover users, service accounts, invalid issuer, invalid audience, expired tokens, bad signatures, and identity extraction.

### Audit Logger

- **Responsibility**: Record metadata-only usage events for governance, debugging, and adoption feedback.
- **Domain role**: Domain event sink for Company Context usage.
- **Interface**: Accepts tool-call, resource-read, document-lookup, validation-error, and runtime-error events. Each event includes caller identity, operation name, safe arguments, returned document identities, build identity, latency, and error information where applicable. It hides log formatting, destination details, and redaction.
- **Dependencies**: MCP Runtime, Auth Boundary, logging destination.
- **Seam**: Tested with runtime calls and failures. Assertions cover metadata-only logging, no document body logging, safe argument handling, build identity inclusion, and error event shape.

### Semantic Search Adapter

- **Responsibility**: Provide v1.1 semantic search over every published document.
- **Domain role**: Future retrieval service over the Published Corpus Snapshot.
- **Interface**: Accepts a search query, optional metadata filters, and optional pagination. Outputs matching chunks, document identities, scores, metadata, and index/build information. It hides embedding generation, vector index selection, chunking, scoring, and metadata filter translation.
- **Dependencies**: Published Corpus Snapshot, future semantic index store, MCP Runtime.
- **Seam**: Out of scope for v1 implementation, but the design seam is the search operation boundary. Future tests should assert chunk provenance, filter behavior, score presence, document drill-down, and index/build identity.

## Data & Contracts

### Published Corpus Snapshot

The Published Corpus Snapshot is the central read model loaded by the runtime. It is addressed through a stable S3 location and activated by a root corpus index. The root index is the runtime entry point; runtime must not discover arbitrary S3 objects.

The snapshot contains build information, an active document catalog, an active tool catalog, validation diagnostics, generated service-map documents as ordinary documents, and optional future index references. V1 may overwrite the S3 location in place, but the publisher writes the root index last so it acts as the commit point.

### Published Document

A Published Document has stable document identity, title, clean Markdown body, source metadata, timestamps, token count, content hash, and a resource URI derived from document identity. Authored and imported documents require explicit identity and title. Generated service-map documents derive identity from canonical service identity and are treated as normal published documents by the runtime.

Document identity is the only supported reference from manifests and tool catalogs. Source paths, Confluence URLs, Datadog identifiers, and S3 locations are provenance metadata, not operational references.

### Tool Manifest

A Tool Manifest is authored in the docs repository and describes one retrieval-only context tool. V1 manifests define one first-class tool, one required strict enum parameter, and variants mapping enum values to ordered whole-document identities.

Tool manifests do not define search behavior, section selection, link expansion, summarization, answer generation, or truncation. They are curated document-selection contracts.

### Manifest Retrieval Profile

A Manifest Retrieval Profile is the compiled form of a valid Tool Manifest. It is what the runtime uses to register the MCP tool and resolve calls. It contains the tool identity, description, strict input contract, allowed enum values, variant-to-document mapping, token budget metadata, computed token counts, and activation status.

For v1, a retrieval profile has exactly one required enum parameter. Future versions may support richer dimensions, but that is intentionally excluded from the v1 contract.

### Context Bundle

A Context Bundle is the output of a manifest-defined tool invocation. It contains tool identity, request arguments, selected variant, build identity, ordered returned document identities, and separate document blocks.

Each document block contains document identity, title, resource URI, source metadata, timestamps where available, token count where available, and clean Markdown body. Document blocks are not merged or summarized.

### Validation Diagnostic

A Validation Diagnostic records publish-time decisions and problems. It identifies the subject, severity, diagnostic code, human-readable message, relevant dependency, and activation effect. Diagnostics can apply to documents, manifests, tool variants, token budgets, catalog artifacts, or the corpus root index.

Validation supports partial availability: invalid manifests or over-budget variants can be held back while unrelated valid documents and tools remain active. A corrupt or unloadable root index prevents activation.

### Build Information

Build Information records publish time, build identity, source revisions, importer versions, generator versions, Confluence import timestamp where available, Datadog snapshot timestamp where available, and corpus schema version. Runtime includes build identity in status responses and audit events.

## Open Questions

- Which Keycloak claims should define caller identity for users and service accounts?
- Is there an existing gateway that can validate Keycloak tokens and pass trusted identity headers, or should the runtime use direct JWT validation in the first production deployment?
- Which deployment platform should run the remote HTTP MCP service?
- What exact token counting policy should publish validation use?
- What exact service identity normalization rule should generated service-map document identities use?
- Which semantic search technology should be selected for v1.1 after chunking, embedding, and filter requirements are clearer?
