# Context: Company Context MCP

This glossary defines the domain language for the Company Context MCP. Use these terms in issues, designs, tests, implementation names, and future planning.

## Core Concepts

| Term | Definition | Aliases to avoid |
| ---- | ---------- | ---------------- |
| **Company Context MCP** | A read-only MCP service that gives coding agents trusted company knowledge through tools and resources. | Keystone, docs MCP, company wiki MCP |
| **Company Context** | Reviewed company knowledge that is useful when changing, deploying, or reasoning about software. | Knowledge base, wiki dump, agent memory |
| **Coding Agent** | An automated coding assistant that consumes company context while doing engineering work. | Bot, AI, assistant |
| **Upstream Source** | A system that provides source material before it is normalized and published. | Source of truth, backend source |
| **Read-Only Projection** | A served view of knowledge authored and governed outside the MCP. | Authoring system, editable docs store |
| **Published Corpus Snapshot** | The active read model of documents, tools, diagnostics, and build information loaded by the MCP runtime. | Corpus, index, bundle, snapshot |
| **Root Corpus Index** | The activation artifact that points the runtime at the catalogs and build information for one published snapshot. | Root manifest, latest file, S3 manifest |
| **Build Information** | Metadata describing when and from which upstream revisions a Published Corpus Snapshot was produced. | Build metadata, release info |

## Documents And Identity

| Term | Definition | Aliases to avoid |
| ---- | ---------- | ---------------- |
| **Published Document** | A clean Markdown document in the active corpus with stable identity, title, metadata, and body. | Doc, page, file |
| **Document Identity** | The stable `doc_id` used to reference a Published Document across manifests, resources, and tool outputs. | Path, URL, filename, document key |
| **Source Record** | Raw upstream content plus source metadata collected before normalization. | Raw doc, imported page |
| **Generated Service Map Document** | A Published Document generated from a Datadog Service Catalog snapshot for one service. | Datadog doc, service catalog page |
| **Resource URI** | The MCP resource identifier derived from Document Identity. | Link, URL, path |
| **Clean Markdown Body** | A Published Document body after frontmatter and source-specific formatting have been removed. | Rendered content, stripped content |
| **Frontmatter** | Structured metadata embedded at the top of authored or imported Markdown before publishing. | Header metadata, YAML header |

## Tools And Manifests

| Term | Definition | Aliases to avoid |
| ---- | ---------- | ---------------- |
| **Context Tool** | A first-class MCP tool that returns curated company context for a specific task shape. | Custom tool, retrieval endpoint, context pack tool |
| **Tool Manifest** | An authored file that defines one retrieval-only Context Tool and its document selections. | Tool config, pack config, bundle manifest |
| **Manifest Retrieval Profile** | The compiled active form of a valid Tool Manifest used by the runtime to register and invoke a Context Tool. | Compiled manifest, context pack, retrieval config |
| **Variant** | The document selection resolved for one allowed parameter value in a Tool Manifest. | Case, branch, option |
| **Strict Enum Parameter** | A required tool argument whose allowed values are exactly defined by the published catalog. | Free-form input, fuzzy parameter |
| **Context Bundle** | The structured output of a Context Tool invocation, containing separate Published Document blocks. | Answer, summary, merged Markdown |
| **Whole-Document Include** | A manifest reference that includes an entire Published Document by Document Identity. | Section include, link expansion |

## Publishing And Validation

| Term | Definition | Aliases to avoid |
| ---- | ---------- | ---------------- |
| **Publish Pipeline** | The process that collects sources, normalizes documents, validates manifests, and writes the Published Corpus Snapshot. | Sync job, import job |
| **Document Normalization** | The conversion of Source Records into Published Documents with stable identity and clean Markdown. | Importing, rendering |
| **Publish Validator** | The policy service that decides which documents, tools, and variants are active or held back. | Linter, checker |
| **Validation Diagnostic** | A structured publish-time message explaining a problem, warning, or activation decision. | Error text, validation log |
| **Active Artifact** | A document, tool, or variant that passed validation and is served by the runtime. | Valid item, published item |
| **Held-Back Artifact** | A document, tool, or variant that failed validation and is not served while unrelated valid artifacts remain active. | Failed item, skipped item |
| **Token Budget** | A publish-time maximum size for a resolved Context Tool output. | Runtime truncation limit, context limit |

## Runtime And Access

| Term | Definition | Aliases to avoid |
| ---- | ---------- | ---------------- |
| **MCP Runtime** | The remote service that loads a Published Corpus Snapshot and serves MCP tools and resources. | Server, app, API |
| **Remote MCP** | The production HTTP MCP service used by company agents. | Hosted server, web MCP |
| **Stdio Development Mode** | A local runtime mode used for development and testing outside production. | Local production mode |
| **Auth Boundary** | The layer that authenticates callers before they access the MCP Runtime. | Login code, permissions layer |
| **Caller Identity** | The authenticated user or service account recorded in audit events. | User, principal, client |
| **Audit Event** | A metadata-only record of tool calls, resource reads, document lookups, and errors. | Log line, audit log |
| **Semantic Search Adapter** | A future retrieval component that searches published documents by meaning and returns chunks with document identities. | Vector MCP, search engine, answer engine |

## Relationships

- A **Published Corpus Snapshot** contains many **Published Documents**, many active **Context Tools**, **Validation Diagnostics**, and one **Build Information** record.
- A **Root Corpus Index** activates exactly one **Published Corpus Snapshot** for the runtime to load.
- A **Published Document** has exactly one **Document Identity**.
- A **Resource URI** resolves to exactly one **Published Document**.
- A **Tool Manifest** defines exactly one **Context Tool**.
- A **Manifest Retrieval Profile** is compiled from exactly one valid **Tool Manifest**.
- A **Context Tool** has one or more **Variants**.
- A **Variant** contains an ordered list of **Whole-Document Includes**.
- A **Context Bundle** contains one or more separate **Published Document** blocks.
- A **Held-Back Artifact** is visible through diagnostics but is not exposed as an active tool, variant, or resource.
- The **MCP Runtime** reads from a **Published Corpus Snapshot** and never queries **Upstream Sources** during normal tool or resource calls.
- The **Semantic Search Adapter** will search **Published Documents** and return chunks that point back to **Document Identity**.

## Example Dialogue

> **Dev:** "Should `get_suspensions_context` search Confluence when the agent calls it?"
>
> **Domain expert:** "No. It is a **Context Tool** backed by a **Manifest Retrieval Profile**, so it returns the **Published Documents** selected by the **Tool Manifest**."
>
> **Dev:** "What if one selected document is too large?"
>
> **Domain expert:** "That is caught by the **Token Budget** in the **Publish Pipeline**. The **MCP Runtime** must not truncate a **Context Bundle** at runtime."
>
> **Dev:** "How does the runtime know which files to read from S3?"
>
> **Domain expert:** "It loads the **Root Corpus Index**, which activates a **Published Corpus Snapshot**. Runtime does not discover arbitrary S3 keys."

## Flagged Ambiguities

- "Context pack" was discussed but is not the canonical term. Use **Tool Manifest** for the authored selection file, **Manifest Retrieval Profile** for the compiled runtime contract, and **Context Bundle** for the tool output.
- "Document", "file", and "page" are not interchangeable. Use **Published Document** for corpus content, **Source Record** for upstream raw content, and **Document Identity** for the stable reference.
- "Source of truth" is too vague in this system. Use **Upstream Source** for systems like Git, Confluence, and Datadog, and **Read-Only Projection** for what the MCP serves.
- "Search" must not imply answer generation. Use **Semantic Search Adapter** for the future v1.1 retrieval component, and keep **Context Tools** deterministic and manifest-backed.
- "Token budget" must not mean runtime truncation. It is a publish-time validation gate for resolved **Context Tool** outputs.
