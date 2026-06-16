import { describe, expect, it } from "vitest";

import { collectConfluencePages } from "../src/adapters/confluence.js";
import { publishCorpusSnapshot } from "../src/publish/corpus.js";
import { CompanyContextRuntime } from "../src/runtime/company-context-runtime.js";
import type { BuildInformation } from "../src/domain/types.js";

const build: BuildInformation = {
  buildId: "confluence-build",
  publishedAt: "2026-06-16T18:00:00.000Z",
  sourceRevisions: { confluence: "fixture-export-1" },
  importerVersions: { confluence: "1.0.0" },
  confluenceImportedAt: "2026-06-16T17:55:00.000Z"
};

describe("explicit Confluence page imports", () => {
  it("imports only explicitly configured page selections from fixture exports", () => {
    const sourceRecords = collectConfluencePages({
      collectedAt: "2026-06-16T17:55:00.000Z",
      pages: [
        {
          pageId: "12345",
          url: "https://confluence.example/pages/12345",
          contentMarkdown: `---\ndoc_id: confluence.deployments\ntitle: Deployment Playbook\n---\n# Deployment Playbook\n\nImported from Confluence.`
        }
      ],
      fixtureExports: [
        {
          pageId: "12345",
          exportedAt: "2026-06-16T17:54:00.000Z"
        },
        {
          pageId: "99999",
          url: "https://confluence.example/pages/99999",
          contentMarkdown: `---\ndoc_id: confluence.unselected\ntitle: Unselected\n---\n# Should Not Import`
        }
      ]
    });

    expect(sourceRecords).toEqual([
      expect.objectContaining({
        kind: "imported_confluence",
        sourceId: "confluence:12345",
        docId: "confluence.deployments",
        title: "Deployment Playbook",
        body: "# Deployment Playbook\n\nImported from Confluence.",
        source: {
          kind: "confluence",
          pageId: "12345",
          url: "https://confluence.example/pages/12345",
          exportedAt: "2026-06-16T17:54:00.000Z"
        }
      })
    ]);
  });

  it("serves imported Confluence documents from the Published Corpus Snapshot", () => {
    const app = new CompanyContextRuntime(
      publishCorpusSnapshot({
        build,
        sourceRecords: collectConfluencePages({
          collectedAt: "2026-06-16T17:55:00.000Z",
          pages: [
            {
              pageId: "12345",
              url: "https://confluence.example/pages/12345",
              contentMarkdown: `---\ndoc_id: confluence.deployments\ntitle: Deployment Playbook\n---\n# Deployment Playbook\n\nImported from Confluence.`
            }
          ],
          fixtureExports: [{ pageId: "12345" }]
        })
      })
    );

    expect(app.listResources()).toContainEqual(
      expect.objectContaining({
        uri: "company-context://documents/confluence.deployments",
        title: "Deployment Playbook"
      })
    );
    expect(app.getCompanyDoc("confluence.deployments")).toEqual(
      expect.objectContaining({
        source: expect.objectContaining({
          kind: "confluence",
          pageId: "12345",
          url: "https://confluence.example/pages/12345"
        }),
        body: "# Deployment Playbook\n\nImported from Confluence."
      })
    );
  });

  it("requires explicit Document Identity and title for imported pages before activation", () => {
    const snapshot = publishCorpusSnapshot({
      build,
      sourceRecords: collectConfluencePages({
        collectedAt: "2026-06-16T17:55:00.000Z",
        pages: [
          {
            pageId: "missing-doc-id",
            url: "https://confluence.example/pages/missing-doc-id",
            contentMarkdown: `---\ntitle: Missing Identity\n---\n# Missing Identity`
          },
          {
            pageId: "missing-title",
            url: "https://confluence.example/pages/missing-title",
            contentMarkdown: `---\ndoc_id: confluence.missing_title\n---\n# Missing Title`
          }
        ],
        fixtureExports: [{ pageId: "missing-doc-id" }, { pageId: "missing-title" }]
      })
    });

    expect(snapshot.documentCatalog.documents).toEqual([]);
    expect(snapshot.validationReport.diagnostics).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "missing_document_identity",
          subject: { kind: "source_record", id: "confluence:missing-doc-id" }
        }),
        expect.objectContaining({
          code: "missing_document_title",
          subject: { kind: "source_record", id: "confluence:missing-title" }
        })
      ])
    );
  });
});
