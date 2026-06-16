import matter from "gray-matter";

import type { SourceMetadata, SourceRecord } from "../domain/types.js";

export interface ConfluencePageSelection {
  pageId: string;
  url: string;
  contentMarkdown: string;
}

export interface ConfluenceFixtureExport {
  pageId: string;
  url?: string;
  contentMarkdown?: string;
  exportedAt?: string;
}

export interface CollectConfluencePagesInput {
  pages: ConfluencePageSelection[];
  fixtureExports: ConfluenceFixtureExport[];
  collectedAt: string;
}

export function collectConfluencePages(input: CollectConfluencePagesInput): SourceRecord[] {
  const fixtureExportsByPageId = new Map(input.fixtureExports.map((fixtureExport) => [fixtureExport.pageId, fixtureExport]));

  return input.pages.map((page) => {
    const fixtureExport = fixtureExportsByPageId.get(page.pageId);
    const contentMarkdown = page.contentMarkdown || fixtureExport?.contentMarkdown || "";
    const parsed = matter(contentMarkdown);
    const source: SourceMetadata = {
      kind: "confluence",
      pageId: page.pageId
    };
    const url = page.url || fixtureExport?.url;
    if (url) {
      source.url = url;
    }
    if (fixtureExport?.exportedAt) {
      source.exportedAt = fixtureExport.exportedAt;
    }

    const record: SourceRecord = {
      kind: "imported_confluence",
      sourceId: `confluence:${page.pageId}`,
      body: parsed.content.trim(),
      source,
      collectedAt: input.collectedAt
    };

    if (typeof parsed.data.doc_id === "string" && parsed.data.doc_id.trim().length > 0) {
      record.docId = parsed.data.doc_id.trim();
    }
    if (typeof parsed.data.title === "string" && parsed.data.title.trim().length > 0) {
      record.title = parsed.data.title.trim();
    }

    return record;
  });
}
