export type SourceKind = "git" | "confluence" | "datadog_service_catalog" | "fixture";

export interface SourceMetadata {
  kind: SourceKind;
  path?: string;
  url?: string;
  pageId?: string;
  serviceName?: string;
  collectedAt?: string;
  [key: string]: unknown;
}

export interface SourceRecord {
  kind: "authored_markdown" | "imported_confluence" | "generated_service_map";
  sourceId: string;
  docId?: string;
  title?: string;
  body: string;
  source: SourceMetadata;
  collectedAt: string;
}

export interface BuildInformation {
  buildId: string;
  publishedAt: string;
  sourceRevisions: Record<string, string>;
  importerVersions: Record<string, string>;
  generatorVersions?: Record<string, string>;
  confluenceImportedAt?: string;
  datadogSnapshotAt?: string;
  corpusSchemaVersion?: number;
}

export type ValidationSeverity = "info" | "warning" | "error";
export type ActivationEffect = "active" | "held_back" | "blocks_publish" | "none";

export interface ValidationDiagnostic {
  subject: {
    kind: string;
    id: string;
  };
  severity: ValidationSeverity;
  code: string;
  message: string;
  dependency?: Record<string, unknown>;
  activationEffect: ActivationEffect;
}

export interface PublishedDocument {
  docId: string;
  title: string;
  body: string;
  resourceUri: string;
  source: SourceMetadata;
  createdAt?: string;
  updatedAt?: string;
  tokenCount: number;
  contentHash: string;
  active: true;
}

export interface PublishedDocumentCatalogEntry {
  docId: string;
  title: string;
  resourceUri: string;
  source: SourceMetadata;
  tokenCount: number;
  contentHash: string;
  active: boolean;
}

export interface DocumentCatalog {
  documents: PublishedDocumentCatalogEntry[];
}

export interface ValidationReport {
  diagnostics: ValidationDiagnostic[];
}

export interface RootCorpusIndex {
  schemaVersion: 1;
  buildId: string;
  activationArtifact: true;
  artifacts: {
    buildInformation: string | CorpusArtifactReference;
    documentCatalog: string | CorpusArtifactReference;
    toolCatalog: string | CorpusArtifactReference;
    validationReport: string | CorpusArtifactReference;
    documents: Record<string, string | CorpusArtifactReference>;
  };
}

export interface CorpusArtifactReference {
  key: string;
  sha256?: string;
}

export interface ToolCatalog {
  tools: ManifestRetrievalProfile[];
}

export interface PublishedCorpusSnapshot {
  rootIndex: RootCorpusIndex;
  buildInfo: BuildInformation;
  documentCatalog: DocumentCatalog;
  toolCatalog: ToolCatalog;
  validationReport: ValidationReport;
  documentsById: Record<string, PublishedDocument>;
}

export interface StrictEnumParameter {
  name: string;
  description: string;
  allowedValues: string[];
}

export interface ToolManifestVariant {
  value: string;
  documentIds: string[];
  tokenBudget?: number;
}

export interface ToolManifest {
  name: string;
  description: string;
  parameter: StrictEnumParameter;
  variants: ToolManifestVariant[];
  tokenBudget?: number;
}

export interface ManifestRetrievalProfile {
  name: string;
  description: string;
  parameter: StrictEnumParameter;
  variants: ToolManifestVariant[];
  inputSchema: Record<string, unknown>;
  active: true;
}

export interface ResourceDescriptor {
  uri: string;
  name: string;
  title: string;
  mimeType: "text/markdown";
  metadata: {
    docId: string;
    source: SourceMetadata;
    buildId: string;
  };
}

export interface PublishedDocumentBlock {
  docId: string;
  title: string;
  resourceUri: string;
  source: SourceMetadata;
  tokenCount: number;
  contentHash: string;
  body: string;
}

export interface ContextBundle {
  toolName: string;
  buildId: string;
  arguments: Record<string, string>;
  selectedVariant: string;
  returnedDocIds: string[];
  outputMode: "whole_documents";
  truncated: false;
  documents: PublishedDocumentBlock[];
}

export interface RuntimeToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export type RuntimeToolResult = PublishedDocumentBlock | ContextBundle;

export interface RuntimeStatus {
  buildId: string;
  diagnostics: ValidationDiagnostic[];
  heldBackArtifacts: ValidationDiagnostic[];
}
