import { describe, expect, it } from "vitest";

import { publishCorpusSnapshot } from "../src/publish/corpus.js";
import type { SourceRecord } from "../src/domain/types.js";

const build = {
  buildId: "build-2026-06-16",
  publishedAt: "2026-06-16T18:00:00.000Z",
  sourceRevisions: { git: "abc123" },
  importerVersions: { fixture: "1.0.0" }
};

type SourceRecordOverrides = Partial<Omit<SourceRecord, "docId" | "title">> & {
  docId?: string | undefined;
  title?: string | undefined;
};

function authored(overrides: SourceRecordOverrides = {}): SourceRecord {
  const record: SourceRecord = {
    kind: "authored_markdown",
    sourceId: "git:docs/context.md",
    docId: "engineering.standards.typescript",
    title: "TypeScript Standards",
    body: "# TypeScript Standards\n\nUse strict TypeScript.",
    source: {
      kind: "git",
      path: "docs/context.md",
      url: "https://github.example/acme/repo/docs/context.md"
    },
    collectedAt: "2026-06-16T17:50:00.000Z"
  };

  const { docId, title, ...rest } = overrides;
  Object.assign(record, rest);
  if ("docId" in overrides) {
    if (docId === undefined) {
      delete record.docId;
    } else {
      record.docId = docId;
    }
  }
  if ("title" in overrides) {
    if (title === undefined) {
      delete record.title;
    } else {
      record.title = title;
    }
  }
  return record;
}

describe("Published Corpus Snapshot publishing", () => {
  it("produces a root-indexed snapshot with one active Published Document and validation artifacts", () => {
    const snapshot = publishCorpusSnapshot({
      build,
      sourceRecords: [authored()]
    });

    expect(snapshot.rootIndex).toMatchObject({
      schemaVersion: 1,
      buildId: "build-2026-06-16",
      activationArtifact: true,
      artifacts: {
        buildInformation: "build-info.json",
        documentCatalog: "document-catalog.json",
        validationReport: "validation-report.json"
      }
    });
    expect(snapshot.buildInfo).toMatchObject(build);
    expect(snapshot.documentCatalog.documents).toEqual([
      expect.objectContaining({
        docId: "engineering.standards.typescript",
        title: "TypeScript Standards",
        active: true,
        resourceUri: "company-context://documents/engineering.standards.typescript"
      })
    ]);
    expect(snapshot.documentsById["engineering.standards.typescript"]).toEqual(
      expect.objectContaining({
        docId: "engineering.standards.typescript",
        title: "TypeScript Standards",
        body: "# TypeScript Standards\n\nUse strict TypeScript."
      })
    );
    expect(snapshot.validationReport.diagnostics).toContainEqual(
      expect.objectContaining({
        code: "published_document_active",
        severity: "info",
        activationEffect: "active"
      })
    );
  });

  it("holds back authored or imported fixture documents without Document Identity or title", () => {
    const snapshot = publishCorpusSnapshot({
      build,
      sourceRecords: [
        authored({ sourceId: "git:missing-doc-id.md", docId: undefined }),
        authored({ sourceId: "git:missing-title.md", docId: "missing.title", title: undefined })
      ]
    });

    expect(snapshot.documentCatalog.documents).toEqual([]);
    expect(snapshot.validationReport.diagnostics).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "missing_document_identity",
          subject: { kind: "source_record", id: "git:missing-doc-id.md" },
          activationEffect: "held_back"
        }),
        expect.objectContaining({
          code: "missing_document_title",
          subject: { kind: "source_record", id: "git:missing-title.md" },
          activationEffect: "held_back"
        })
      ])
    );
  });

  it("holds back duplicate Document Identity values before they can become active", () => {
    const snapshot = publishCorpusSnapshot({
      build,
      sourceRecords: [
        authored({ sourceId: "git:first.md" }),
        authored({ sourceId: "git:second.md", body: "# Different Body" })
      ]
    });

    expect(snapshot.documentCatalog.documents).toEqual([]);
    expect(snapshot.documentsById).toEqual({});
    expect(snapshot.validationReport.diagnostics).toContainEqual(
      expect.objectContaining({
        code: "duplicate_document_identity",
        subject: { kind: "document", id: "engineering.standards.typescript" },
        activationEffect: "held_back",
        dependency: {
          kind: "source_record",
          ids: ["git:first.md", "git:second.md"]
        }
      })
    );
  });
});
