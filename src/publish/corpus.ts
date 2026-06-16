import { createHash } from "node:crypto";

import type {
  BuildInformation,
  DocumentCatalog,
  PublishedCorpusSnapshot,
  PublishedDocument,
  PublishedDocumentCatalogEntry,
  RootCorpusIndex,
  SourceRecord,
  ToolManifest,
  ToolCatalog,
  ValidationDiagnostic,
  ValidationReport
} from "../domain/types.js";
import { compileToolManifests } from "./manifests.js";

export interface PublishCorpusSnapshotInput {
  build: BuildInformation;
  sourceRecords: SourceRecord[];
  toolManifests?: ToolManifest[];
}

export function publishCorpusSnapshot(input: PublishCorpusSnapshotInput): PublishedCorpusSnapshot {
  const diagnostics: ValidationDiagnostic[] = [];
  const candidates: SourceRecord[] = [];

  for (const sourceRecord of input.sourceRecords) {
    if (!sourceRecord.docId) {
      diagnostics.push({
        subject: { kind: "source_record", id: sourceRecord.sourceId },
        severity: "error",
        code: "missing_document_identity",
        message: "Authored or imported documents require a Document Identity before activation.",
        activationEffect: "held_back"
      });
      continue;
    }

    if (!sourceRecord.title) {
      diagnostics.push({
        subject: { kind: "source_record", id: sourceRecord.sourceId },
        severity: "error",
        code: "missing_document_title",
        message: "Authored or imported documents require a title before activation.",
        activationEffect: "held_back"
      });
      continue;
    }

    candidates.push(sourceRecord);
  }

  const sourceIdsByDocId = new Map<string, string[]>();
  for (const candidate of candidates) {
    const existing = sourceIdsByDocId.get(candidate.docId!) ?? [];
    existing.push(candidate.sourceId);
    sourceIdsByDocId.set(candidate.docId!, existing);
  }

  const duplicateDocIds = new Set<string>();
  for (const [docId, sourceIds] of sourceIdsByDocId.entries()) {
    if (sourceIds.length > 1) {
      duplicateDocIds.add(docId);
      diagnostics.push({
        subject: { kind: "document", id: docId },
        severity: "error",
        code: "duplicate_document_identity",
        message: `Document Identity '${docId}' is used by multiple source records.`,
        dependency: { kind: "source_record", ids: sourceIds },
        activationEffect: "held_back"
      });
    }
  }

  const documentsById: Record<string, PublishedDocument> = {};
  for (const candidate of candidates) {
    const docId = candidate.docId!;
    if (duplicateDocIds.has(docId)) {
      continue;
    }

    const document = toPublishedDocument(candidate);
    documentsById[document.docId] = document;
    diagnostics.push({
      subject: { kind: "document", id: document.docId },
      severity: "info",
      code: "published_document_active",
      message: `Published Document '${document.docId}' is active.`,
      activationEffect: "active"
    });
  }

  const documentCatalog: DocumentCatalog = {
    documents: Object.values(documentsById).map(toCatalogEntry)
  };
  const validationReport: ValidationReport = { diagnostics };
  const toolCatalog: ToolCatalog = {
    tools: compileToolManifests(input.toolManifests ?? [], documentsById, diagnostics)
  };
  const buildInfo: BuildInformation = {
    corpusSchemaVersion: 1,
    ...input.build
  };

  const rootIndex = createRootCorpusIndex(buildInfo.buildId, documentsById);

  return {
    rootIndex,
    buildInfo,
    documentCatalog,
    toolCatalog,
    validationReport,
    documentsById
  };
}

export function createResourceUri(docId: string): string {
  return `company-context://documents/${encodeURIComponent(docId)}`;
}

export function tokenCountForBody(body: string): number {
  const tokens = body.trim().split(/\s+/).filter(Boolean);
  return tokens.length;
}

export function hashContent(content: string): string {
  return createHash("sha256").update(content).digest("hex");
}

function toPublishedDocument(sourceRecord: SourceRecord): PublishedDocument {
  const body = sourceRecord.body;
  return {
    docId: sourceRecord.docId!,
    title: sourceRecord.title!,
    body,
    resourceUri: createResourceUri(sourceRecord.docId!),
    source: {
      ...sourceRecord.source,
      collectedAt: sourceRecord.collectedAt
    },
    tokenCount: tokenCountForBody(body),
    contentHash: hashContent(body),
    active: true
  };
}

function toCatalogEntry(document: PublishedDocument): PublishedDocumentCatalogEntry {
  return {
    docId: document.docId,
    title: document.title,
    resourceUri: document.resourceUri,
    source: document.source,
    tokenCount: document.tokenCount,
    contentHash: document.contentHash,
    active: true
  };
}

function createRootCorpusIndex(buildId: string, documentsById: Record<string, PublishedDocument>): RootCorpusIndex {
  const documentArtifacts = Object.fromEntries(
    Object.keys(documentsById)
      .sort()
      .map((docId) => [docId, `documents/${encodeURIComponent(docId)}.json`])
  );

  return {
    schemaVersion: 1,
    buildId,
    activationArtifact: true,
    artifacts: {
      buildInformation: "build-info.json",
      documentCatalog: "document-catalog.json",
      toolCatalog: "tool-catalog.json",
      validationReport: "validation-report.json",
      documents: documentArtifacts
    }
  };
}
