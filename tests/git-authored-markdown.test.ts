import { describe, expect, it } from "vitest";

import { collectGitAuthoredMarkdown } from "../src/adapters/git-authored-markdown.js";
import { publishCorpusSnapshot } from "../src/publish/corpus.js";
import { CompanyContextRuntime } from "../src/runtime/company-context-runtime.js";
import type { BuildInformation } from "../src/domain/types.js";

const build: BuildInformation = {
  buildId: "git-build",
  publishedAt: "2026-06-16T18:00:00.000Z",
  sourceRevisions: { git: "abc123" },
  importerVersions: { gitAuthoredMarkdown: "1.0.0" }
};

describe("Git-authored Markdown ingestion", () => {
  it("collects Markdown fixtures as Source Records and strips frontmatter from served Published Documents", () => {
    const sourceRecords = collectGitAuthoredMarkdown({
      collectedAt: "2026-06-16T17:50:00.000Z",
      files: [
        {
          path: "docs/standards/typescript.md",
          sourceUrl: "https://github.example/acme/standards/docs/standards/typescript.md",
          content: `---\ndoc_id: standards.typescript\ntitle: TypeScript Standards\n---\n# TypeScript Standards\n\nUse strict mode.`
        }
      ]
    });

    expect(sourceRecords).toEqual([
      expect.objectContaining({
        kind: "authored_markdown",
        sourceId: "git:docs/standards/typescript.md",
        docId: "standards.typescript",
        title: "TypeScript Standards",
        body: "# TypeScript Standards\n\nUse strict mode.",
        source: {
          kind: "git",
          path: "docs/standards/typescript.md",
          url: "https://github.example/acme/standards/docs/standards/typescript.md"
        }
      })
    ]);

    const app = new CompanyContextRuntime(
      publishCorpusSnapshot({
        build,
        sourceRecords
      })
    );

    expect(app.listResources()).toContainEqual(
      expect.objectContaining({
        uri: "company-context://documents/standards.typescript",
        title: "TypeScript Standards"
      })
    );
    expect(app.getCompanyDoc("standards.typescript")).toEqual(
      expect.objectContaining({
        docId: "standards.typescript",
        source: expect.objectContaining({
          kind: "git",
          path: "docs/standards/typescript.md",
          url: "https://github.example/acme/standards/docs/standards/typescript.md"
        }),
        body: "# TypeScript Standards\n\nUse strict mode."
      })
    );
    expect(app.getCompanyDoc("standards.typescript").body).not.toContain("doc_id:");
  });

  it("requires frontmatter doc_id and title before Git-authored documents become active", () => {
    const snapshot = publishCorpusSnapshot({
      build,
      sourceRecords: collectGitAuthoredMarkdown({
        collectedAt: "2026-06-16T17:50:00.000Z",
        files: [
          {
            path: "docs/missing-doc-id.md",
            content: `---\ntitle: Missing Identity\n---\n# Missing Identity`
          },
          {
            path: "docs/missing-title.md",
            content: `---\ndoc_id: missing.title\n---\n# Missing Title`
          }
        ]
      })
    });

    expect(snapshot.documentCatalog.documents).toEqual([]);
    expect(snapshot.validationReport.diagnostics).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "missing_document_identity",
          subject: { kind: "source_record", id: "git:docs/missing-doc-id.md" }
        }),
        expect.objectContaining({
          code: "missing_document_title",
          subject: { kind: "source_record", id: "git:docs/missing-title.md" }
        })
      ])
    );
  });

  it("detects duplicate Git-authored Document Identity values during publish", () => {
    const snapshot = publishCorpusSnapshot({
      build,
      sourceRecords: collectGitAuthoredMarkdown({
        collectedAt: "2026-06-16T17:50:00.000Z",
        files: [
          {
            path: "docs/a.md",
            content: `---\ndoc_id: duplicate.git\ntitle: Duplicate A\n---\n# A`
          },
          {
            path: "docs/b.md",
            content: `---\ndoc_id: duplicate.git\ntitle: Duplicate B\n---\n# B`
          }
        ]
      })
    });

    expect(snapshot.documentCatalog.documents).toEqual([]);
    expect(snapshot.validationReport.diagnostics).toContainEqual(
      expect.objectContaining({
        code: "duplicate_document_identity",
        dependency: {
          kind: "source_record",
          ids: ["git:docs/a.md", "git:docs/b.md"]
        }
      })
    );
  });
});
