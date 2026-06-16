# Tech Stack: Company Context MCP

## Overall

| Component | Technology |
| --------- | ---------- |
| Source Adapters | TypeScript on Node.js |
| Document Normalizer | TypeScript on Node.js |
| Corpus Registry | TypeScript on Node.js in-process domain module |
| Context Tool Manifest Compiler | TypeScript on Node.js in-process domain module |
| Context Pack Assembler | TypeScript on Node.js in-process domain module |
| Publish Validator | TypeScript on Node.js in-process domain module |
| Published Corpus Store | Amazon S3 |
| MCP Runtime | TypeScript on Node.js, HTTP remote MCP for production, stdio for local development |
| Auth Boundary | Keycloak via gateway-validated identity when available, with direct JWT validation fallback |
| Audit Logger | Structured JSON logs to stdout |
| Publish Pipeline Runner | GitHub Actions |
| Testing | Vitest |
| Schema Validation | Zod |
| Markdown and Frontmatter Processing | unified/remark and gray-matter |
| AWS Client | AWS SDK for JavaScript v3 |
| Semantic Search Adapter | Deferred for v1.1; likely AWS-native candidates to evaluate later |

## Reasoning

### Source Adapters -> TypeScript on Node.js

TypeScript on Node.js is a good fit for Git, Confluence, and Datadog adapters because the work is mostly HTTP/API integration, structured data handling, and publish-time transformation. It also keeps the adapters close to the MCP and validation code if those components share types or schemas.

### Document Normalizer -> TypeScript on Node.js

The Document Normalizer stays in TypeScript on Node.js for consistency with the Source Adapters. It avoids a language boundary inside the publish pipeline and keeps Markdown processing, metadata mapping, and token-count preparation in the same runtime.

### Corpus Registry -> TypeScript on Node.js In-Process Domain Module

The Corpus Registry is part of the publish pipeline's core domain model, not a separate service. Keeping it as an in-process TypeScript module makes document identity validation, catalog construction, and fixture-based tests straightforward.

### Context Tool Manifest Compiler -> TypeScript on Node.js In-Process Domain Module

The Manifest Compiler shares the same TypeScript runtime because it depends directly on the document catalog, schema validation, and MCP-shaped tool definitions. An in-process module keeps the manifest-to-tool contract easy to validate and test.

### Context Pack Assembler -> TypeScript on Node.js In-Process Domain Module

The Context Pack Assembler serves deterministic document bundles from the compiled catalog and loaded corpus snapshot. TypeScript keeps its input and output contracts aligned with the MCP runtime and the compiled manifest model.

### Publish Validator -> TypeScript on Node.js In-Process Domain Module

The Publish Validator belongs inside the publish pipeline and should run before the corpus becomes active. TypeScript keeps validation policies, diagnostics, token budget checks, and manifest checks close to the data they validate.

### Published Corpus Store -> Amazon S3

Amazon S3 is the store for the published read model. It matches the product decision to keep runtime read-only, cheap, and decoupled from source systems. The publisher writes leaf artifacts first and the root corpus index last, making the root index the activation point for the runtime.

### MCP Runtime -> TypeScript on Node.js, HTTP Remote MCP for Production, Stdio for Local Development

The runtime uses TypeScript on Node.js for consistency with the publish-side code and because MCP and JSON-schema-shaped tooling fit naturally in the TypeScript ecosystem. Production should run as a remote HTTP MCP service so authentication, audit logging, caching, and rollout are centralized. Stdio remains useful for local development.

### Auth Boundary -> Keycloak via Gateway-Validated Identity When Available, Direct JWT Validation Fallback

The preferred deployment mode is to let an ingress or API gateway validate Keycloak and pass trusted identity to the MCP runtime. Because the availability of a standard gateway is not confirmed, the runtime should also support direct Keycloak JWT validation by checking signature, issuer, audience, and expiry itself.

### Audit Logger -> Structured JSON Logs to Stdout

Structured JSON logs to stdout avoid committing to a logging vendor or platform before deployment details are known. Deployment infrastructure can ship those logs to the normal observability platform while the application emits metadata-only audit events from day one.

### Publish Pipeline Runner -> GitHub Actions

GitHub Actions fits the repo's current workflow and issue tracker. It can run the publish pipeline on merges to main and provide manual dispatch for Confluence refreshes.

### Testing -> Vitest

Vitest is TypeScript-friendly, fast, and supports the kind of fixture-heavy domain, adapter, and acceptance tests this system needs. Its built-in JUnit reporter also fits the existing CI template, which expects reports under the standard reports directory.

### Schema Validation -> Zod

Zod gives runtime validation while preserving strong TypeScript ergonomics. It is appropriate for tool manifests, config, environment inputs, published catalog artifacts, and strict tool-argument validation.

### Markdown and Frontmatter Processing -> unified/remark and gray-matter

gray-matter keeps frontmatter stripping simple. unified/remark provides a proper Markdown processing path if normalization needs to become stricter over time.

### AWS Client -> AWS SDK for JavaScript v3

AWS SDK for JavaScript v3 is the standard modular client choice for TypeScript services that interact with S3. It fits both the publisher and runtime corpus loader.

### Semantic Search Adapter -> Deferred for v1.1

Semantic search is intentionally out of scope for v1. The likely candidates are AWS-native options such as S3 Vectors or Bedrock Knowledge Bases, but the choice should be made later when chunking, embedding, metadata filtering, and operational requirements are clearer.
