import { describe, expect, it } from "vitest";

import { publishCorpusSnapshot } from "../src/publish/corpus.js";
import { CompanyContextRuntime, RuntimeValidationError } from "../src/runtime/company-context-runtime.js";
import type { BuildInformation, SourceRecord, ToolManifest } from "../src/domain/types.js";

const build: BuildInformation = {
  buildId: "validation-build",
  publishedAt: "2026-06-16T18:00:00.000Z",
  sourceRevisions: { git: "abc123" },
  importerVersions: { fixture: "1.0.0" }
};

function doc(docId: string, title = docId, body = `# ${title}\n\nUseful context.`): SourceRecord {
  return {
    kind: "authored_markdown",
    sourceId: `git:${docId}.md`,
    docId,
    title,
    body,
    source: { kind: "git", path: `${docId}.md` },
    collectedAt: "2026-06-16T17:50:00.000Z"
  };
}

const validManifest: ToolManifest = {
  name: "get_valid_context",
  description: "Valid tool.",
  parameter: {
    name: "topic",
    description: "Topic.",
    allowedValues: ["valid"]
  },
  variants: [{ value: "valid", documentIds: ["valid.doc"] }]
};

describe("publish-time validation and held-back artifacts", () => {
  it("holds back a manifest that references an unknown Document Identity without blocking unrelated active tools", () => {
    const snapshot = publishCorpusSnapshot({
      build,
      sourceRecords: [doc("valid.doc")],
      toolManifests: [
        validManifest,
        {
          name: "get_missing_context",
          description: "Invalid tool.",
          parameter: {
            name: "topic",
            description: "Topic.",
            allowedValues: ["missing"]
          },
          variants: [{ value: "missing", documentIds: ["missing.doc"] }]
        }
      ]
    });
    const app = new CompanyContextRuntime(snapshot);

    expect(app.listTools().map((tool) => tool.name)).toContain("get_valid_context");
    expect(app.listTools().map((tool) => tool.name)).not.toContain("get_missing_context");
    expect(app.getStatus().heldBackArtifacts).toContainEqual(
      expect.objectContaining({
        code: "unknown_document_identity",
        subject: { kind: "tool_variant", id: "get_missing_context:missing" },
        dependency: { kind: "document", id: "missing.doc" }
      })
    );
  });

  it("holds back an over-budget Variant before runtime without truncating valid variants", () => {
    const snapshot = publishCorpusSnapshot({
      build,
      sourceRecords: [
        doc("budget.short", "Budget Short", "# Budget Short\n\nSmall."),
        doc("budget.long", "Budget Long", "# Budget Long\n\nThis document has far too many words for the tiny budget.")
      ],
      toolManifests: [
        {
          name: "get_budget_context",
          description: "Budgeted tool.",
          parameter: {
            name: "size",
            description: "Context size.",
            allowedValues: ["short", "long"]
          },
          variants: [
            { value: "short", documentIds: ["budget.short"], tokenBudget: 10 },
            { value: "long", documentIds: ["budget.long"], tokenBudget: 3 }
          ]
        }
      ]
    });
    const app = new CompanyContextRuntime(snapshot);

    expect(app.listTools()).toContainEqual(
      expect.objectContaining({
        name: "get_budget_context",
        inputSchema: expect.objectContaining({
          properties: {
            size: expect.objectContaining({ enum: ["short"] })
          }
        })
      })
    );
    expect(app.callTool("get_budget_context", { size: "short" })).toEqual(
      expect.objectContaining({
        selectedVariant: "short",
        truncated: false,
        returnedDocIds: ["budget.short"]
      })
    );
    expect(() => app.callTool("get_budget_context", { size: "long" })).toThrow(RuntimeValidationError);
    expect(app.getStatus().heldBackArtifacts).toContainEqual(
      expect.objectContaining({
        code: "token_budget_exceeded",
        subject: { kind: "tool_variant", id: "get_budget_context:long" },
        activationEffect: "held_back"
      })
    );
  });

  it("diagnoses duplicate Document Identity and invalid enum coverage", () => {
    const snapshot = publishCorpusSnapshot({
      build,
      sourceRecords: [
        doc("duplicate.doc", "Duplicate A"),
        { ...doc("duplicate.doc", "Duplicate B"), sourceId: "git:duplicate-b.md" },
        doc("valid.doc")
      ],
      toolManifests: [
        {
          name: "get_invalid_enum_context",
          description: "Invalid enum coverage.",
          parameter: {
            name: "topic",
            description: "Topic.",
            allowedValues: ["covered", "missing"]
          },
          variants: [
            { value: "covered", documentIds: ["valid.doc"] },
            { value: "extra", documentIds: ["valid.doc"] }
          ]
        }
      ]
    });

    expect(snapshot.validationReport.diagnostics).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "duplicate_document_identity",
          activationEffect: "held_back"
        }),
        expect.objectContaining({
          code: "missing_variant_for_enum_value",
          activationEffect: "held_back"
        }),
        expect.objectContaining({
          code: "variant_value_not_allowed",
          activationEffect: "held_back"
        })
      ])
    );
    expect(new CompanyContextRuntime(snapshot).listTools().map((tool) => tool.name)).not.toContain(
      "get_invalid_enum_context"
    );
  });
});
