import { describe, expect, it } from "vitest";

import { publishCorpusSnapshot } from "../src/publish/corpus.js";
import { CompanyContextRuntime, RuntimeValidationError } from "../src/runtime/company-context-runtime.js";
import type { BuildInformation, SourceRecord, ToolManifest } from "../src/domain/types.js";

const build: BuildInformation = {
  buildId: "context-tool-build",
  publishedAt: "2026-06-16T18:00:00.000Z",
  sourceRevisions: { git: "abc123" },
  importerVersions: { fixture: "1.0.0" }
};

const docs: SourceRecord[] = [
  {
    kind: "authored_markdown",
    sourceId: "git:suspensions/rules.md",
    docId: "suspensions.football.rules",
    title: "Football Suspension Rules",
    body: "# Football Suspension Rules\n\nWhole document one.",
    source: { kind: "git", path: "suspensions/rules.md" },
    collectedAt: "2026-06-16T17:50:00.000Z"
  },
  {
    kind: "authored_markdown",
    sourceId: "git:suspensions/escalation.md",
    docId: "suspensions.football.escalation",
    title: "Football Suspension Escalation",
    body: "# Football Suspension Escalation\n\nWhole document two.",
    source: { kind: "git", path: "suspensions/escalation.md" },
    collectedAt: "2026-06-16T17:51:00.000Z"
  }
];

const manifest: ToolManifest = {
  name: "get_suspensions_context",
  description: "Retrieve sport-specific suspensions context.",
  parameter: {
    name: "sport",
    description: "Sport vocabulary value.",
    allowedValues: ["football"]
  },
  variants: [
    {
      value: "football",
      documentIds: ["suspensions.football.rules", "suspensions.football.escalation"]
    }
  ]
};

function runtime() {
  return new CompanyContextRuntime(
    publishCorpusSnapshot({
      build,
      sourceRecords: docs,
      toolManifests: [manifest]
    })
  );
}

describe("manifest-defined Context Tools", () => {
  it("compiles one Tool Manifest into a first-class tool with a strict input contract", () => {
    const tool = runtime()
      .listTools()
      .find((candidate) => candidate.name === "get_suspensions_context");

    expect(tool).toEqual(
      expect.objectContaining({
        name: "get_suspensions_context",
        description: "Retrieve sport-specific suspensions context.",
        inputSchema: {
          type: "object",
          required: ["sport"],
          additionalProperties: false,
          properties: {
            sport: {
              type: "string",
              description: "Sport vocabulary value.",
              enum: ["football"]
            }
          }
        }
      })
    );
  });

  it("returns an ordered Context Bundle made of separate whole Published Document blocks", () => {
    const bundle = runtime().callTool("get_suspensions_context", { sport: "football" });

    expect(bundle).toEqual({
      toolName: "get_suspensions_context",
      buildId: "context-tool-build",
      arguments: { sport: "football" },
      selectedVariant: "football",
      returnedDocIds: ["suspensions.football.rules", "suspensions.football.escalation"],
      outputMode: "whole_documents",
      truncated: false,
      documents: [
        expect.objectContaining({
          docId: "suspensions.football.rules",
          body: "# Football Suspension Rules\n\nWhole document one."
        }),
        expect.objectContaining({
          docId: "suspensions.football.escalation",
          body: "# Football Suspension Escalation\n\nWhole document two."
        })
      ]
    });
    expect(bundle).not.toHaveProperty("summary");
    expect(bundle).not.toHaveProperty("mergedMarkdown");
    expect(bundle).not.toHaveProperty("linksFollowed");
    expect(bundle).not.toHaveProperty("sections");
  });

  it("rejects invalid enum values, missing arguments, and extra arguments before retrieval", () => {
    const app = runtime();

    expect(() => app.callTool("get_suspensions_context", {})).toThrow(RuntimeValidationError);
    expect(() => app.callTool("get_suspensions_context", { sport: "rugby" })).toThrow(
      "Invalid value 'rugby' for sport. Allowed values: football."
    );
    expect(() => app.callTool("get_suspensions_context", { sport: "football", extra: "nope" })).toThrow(
      "get_suspensions_context accepts exactly one argument: sport."
    );
  });
});
