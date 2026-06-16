import { describe, expect, it } from "vitest";

import { createV1StarterFixtureCorpus } from "../src/fixtures/v1-starter-catalog.js";
import { CompanyContextRuntime, RuntimeValidationError } from "../src/runtime/company-context-runtime.js";

function runtime() {
  return new CompanyContextRuntime(createV1StarterFixtureCorpus());
}

describe("v1 starter Context Tool catalog", () => {
  it("exposes the five v1 Context Tools as first-class manifest-defined tools", () => {
    const toolNames = runtime()
      .listTools()
      .map((tool) => tool.name);

    expect(toolNames).toEqual(
      expect.arrayContaining([
        "get_company_doc",
        "get_coding_standards",
        "get_deployment_process",
        "get_service_design",
        "get_service_map",
        "get_suspensions_context"
      ])
    );
  });

  it("defines one required Strict Enum Parameter for each starter tool", () => {
    const toolsByName = new Map(runtime().listTools().map((tool) => [tool.name, tool]));

    expect(toolsByName.get("get_coding_standards")?.inputSchema).toEqual(
      expect.objectContaining({
        required: ["stack"],
        additionalProperties: false,
        properties: {
          stack: expect.objectContaining({ enum: ["typescript"] })
        }
      })
    );
    for (const serviceTool of ["get_deployment_process", "get_service_design", "get_service_map"]) {
      expect(toolsByName.get(serviceTool)?.inputSchema).toEqual(
        expect.objectContaining({
          required: ["service"],
          additionalProperties: false,
          properties: {
            service: expect.objectContaining({ enum: ["payments-api"] })
          }
        })
      );
    }
    expect(toolsByName.get("get_suspensions_context")?.inputSchema).toEqual(
      expect.objectContaining({
        required: ["sport"],
        additionalProperties: false,
        properties: {
          sport: expect.objectContaining({ enum: ["football"] })
        }
      })
    );
  });

  it("invokes all five starter tools and returns ordered whole-document Context Bundles", () => {
    const app = runtime();

    expect(app.callTool("get_coding_standards", { stack: "typescript" })).toEqual(
      expect.objectContaining({
        selectedVariant: "typescript",
        returnedDocIds: ["standards.typescript"],
        outputMode: "whole_documents",
        truncated: false
      })
    );
    expect(app.callTool("get_deployment_process", { service: "payments-api" })).toEqual(
      expect.objectContaining({
        returnedDocIds: ["deployment.payments-api"]
      })
    );
    expect(app.callTool("get_service_design", { service: "payments-api" })).toEqual(
      expect.objectContaining({
        returnedDocIds: ["design.payments-api"]
      })
    );
    expect(app.callTool("get_service_map", { service: "payments-api" })).toEqual(
      expect.objectContaining({
        returnedDocIds: ["service-map.payments-api"],
        documents: [
          expect.objectContaining({
            body: expect.stringContaining("# Payments API Service Map")
          })
        ]
      })
    );
    expect(app.callTool("get_suspensions_context", { sport: "football" })).toEqual(
      expect.objectContaining({
        returnedDocIds: ["suspensions.football"],
        documents: [
          expect.objectContaining({
            body: expect.stringContaining("football suspensions")
          })
        ]
      })
    );
  });

  it("fails clearly for invalid stack, service, and sport values", () => {
    const app = runtime();

    expect(() => app.callTool("get_coding_standards", { stack: "python" })).toThrow(RuntimeValidationError);
    expect(() => app.callTool("get_coding_standards", { stack: "python" })).toThrow("Allowed values: typescript.");
    expect(() => app.callTool("get_service_design", { service: "unknown-service" })).toThrow(
      "Allowed values: payments-api."
    );
    expect(() => app.callTool("get_suspensions_context", { sport: "rugby" })).toThrow("Allowed values: football.");
  });
});
