export { getProjectDescriptor } from "./project.js";
export type { ProjectDescriptor } from "./project.js";
export { auditHttpRuntimeService, auditRuntime, CapturingAuditSink, StdoutAuditSink } from "./audit/audit-events.js";
export { authenticateCaller, AuthError, protectHttpRuntimeService } from "./auth/auth-boundary.js";
export type { CallerIdentity } from "./auth/auth-boundary.js";
export { collectConfluencePages } from "./adapters/confluence.js";
export { canonicalServiceIdentity, collectDatadogServiceMaps } from "./adapters/datadog-service-catalog.js";
export { collectGitAuthoredMarkdown } from "./adapters/git-authored-markdown.js";
export { publishCorpusSnapshot } from "./publish/corpus.js";
export { compileToolManifests } from "./publish/manifests.js";
export {
  CorpusLoadError,
  InMemoryPublishedCorpusStore,
  PublishedCorpusLoader,
  S3PublishedCorpusStore,
  writePublishedCorpusSnapshot
} from "./storage/published-corpus-store.js";
export { createHttpRuntimeService } from "./transports/http-runtime.js";
export { createStdioRuntimeService } from "./transports/stdio-runtime.js";
export { runV1AcceptanceDemo } from "./demo/v1-demo.js";
export { createV1StarterFixtureCorpus, starterToolManifests } from "./fixtures/v1-starter-catalog.js";
export { CompanyContextRuntime, DocumentNotFoundError, RuntimeValidationError } from "./runtime/company-context-runtime.js";
export type {
  BuildInformation,
  CorpusArtifactReference,
  ContextBundle,
  ManifestRetrievalProfile,
  PublishedDocumentBlock,
  PublishedCorpusSnapshot,
  PublishedDocument,
  ResourceDescriptor,
  RuntimeStatus,
  RuntimeToolDefinition,
  RuntimeToolResult,
  SourceRecord,
  ToolManifest,
  ValidationDiagnostic
} from "./domain/types.js";
