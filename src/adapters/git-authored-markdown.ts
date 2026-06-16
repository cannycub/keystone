import matter from "gray-matter";

import type { SourceMetadata, SourceRecord } from "../domain/types.js";

export interface GitAuthoredMarkdownFile {
  path: string;
  content: string;
  sourceUrl?: string;
}

export interface CollectGitAuthoredMarkdownInput {
  files: GitAuthoredMarkdownFile[];
  collectedAt: string;
}

export function collectGitAuthoredMarkdown(input: CollectGitAuthoredMarkdownInput): SourceRecord[] {
  return input.files.map((file) => {
    const parsed = matter(file.content);
    const source: SourceMetadata = {
      kind: "git",
      path: file.path
    };
    if (file.sourceUrl) {
      source.url = file.sourceUrl;
    }

    const record: SourceRecord = {
      kind: "authored_markdown",
      sourceId: `git:${file.path}`,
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
