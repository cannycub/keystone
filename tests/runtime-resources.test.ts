import { describe, expect, it } from "vitest";

import { publishCorpusSnapshot } from "../src/publish/corpus.js";
import { CompanyContextRuntime, DocumentNotFoundError, RuntimeValidationError } from "../src/runtime/company-context-runtime.js";
import type { BuildInformation, SourceRecord } from "../src/domain/types.js";

const build: BuildInformation = {
  buildId: "runtime-build",
  publishedAt: "2026-06-16T18:00:00.000Z",
  sourceRevisions: { git: "abc123" },
  importerVersions: { fixture: "1.0.0" }
};

const sourceRecord: SourceRecord = {
  kind: "authored_markdown",
  sourceId: "git:docs/runtime.md",
  docId: "runtime.context",
  title: "Runtime Context",
  body: "# Runtime Context\n\nThis clean Markdown body has no frontmatter.",
  source: {
    kind: "git",
    path: "docs/runtime.md",
    url: "https://github.example/acme/repo/docs/runtime.md"
  },
  collectedAt: "2026-06-16T17:50:00.000Z"
};

function runtime() {
  return new CompanyContextRuntime(
    publishCorpusSnapshot({
      build,
      sourceRecords: [sourceRecord]
    })
  );
}

describe("MCP Runtime Published Document resources", () => {
  it("lists every active Published Document as an MCP resource descriptor", () => {
    expect(runtime().listResources()).toEqual([
      {
        uri: "company-context://documents/runtime.context",
        name: "Runtime Context",
        title: "Runtime Context",
        mimeType: "text/markdown",
        metadata: {
          docId: "runtime.context",
          source: {
            ...sourceRecord.source,
            collectedAt: sourceRecord.collectedAt
          },
          buildId: "runtime-build"
        }
      }
    ]);
  });

  it("reads a resource as a Published Document block with clean Markdown body and metadata", () => {
    const document = runtime().readResource("company-context://documents/runtime.context");

    expect(document).toMatchObject({
      docId: "runtime.context",
      title: "Runtime Context",
      resourceUri: "company-context://documents/runtime.context",
      source: sourceRecord.source,
      body: "# Runtime Context\n\nThis clean Markdown body has no frontmatter."
    });
    expect(document.body).not.toContain("---");
  });

  it("serves get_company_doc(doc_id) through the runtime tool surface", () => {
    const app = runtime();

    expect(app.listTools()).toContainEqual(
      expect.objectContaining({
        name: "get_company_doc",
        inputSchema: expect.objectContaining({
          additionalProperties: false,
          required: ["doc_id"]
        })
      })
    );
    expect(app.callTool("get_company_doc", { doc_id: "runtime.context" })).toEqual(
      expect.objectContaining({
        docId: "runtime.context",
        body: "# Runtime Context\n\nThis clean Markdown body has no frontmatter."
      })
    );
  });

  it("returns clear errors for missing or inactive Document Identity values", () => {
    const app = runtime();

    expect(() => app.getCompanyDoc("missing.context")).toThrow(DocumentNotFoundError);
    expect(() => app.getCompanyDoc("missing.context")).toThrow(
      "Published Document 'missing.context' was not found or is inactive."
    );
    expect(() => app.callTool("get_company_doc", { doc_id: "missing.context" })).toThrow(DocumentNotFoundError);
  });

  it("rejects invalid resource URIs and malformed get_company_doc arguments clearly", () => {
    const app = runtime();

    expect(() => app.readResource("company-context://documents/missing.context")).toThrow(DocumentNotFoundError);
    expect(() => app.readResource("https://example.invalid/runtime.context")).toThrow(RuntimeValidationError);
    expect(() => app.callTool("get_company_doc", { doc_id: "runtime.context", extra: true })).toThrow(
      RuntimeValidationError
    );
  });
});
