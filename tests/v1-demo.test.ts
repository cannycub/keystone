import { describe, expect, it } from "vitest";

import { runV1AcceptanceDemo } from "../src/demo/v1-demo.js";

describe("v1 acceptance demo", () => {
  it("discovers starter tools, retrieves curated context, drills into a resource, authenticates, and verifies audit", async () => {
    const result = await runV1AcceptanceDemo();

    expect(result.discoveredTools).toEqual(
      expect.arrayContaining([
        "get_coding_standards",
        "get_deployment_process",
        "get_service_design",
        "get_service_map",
        "get_suspensions_context"
      ])
    );
    expect(result.suspensionsContext.returnedDocIds).toEqual(["suspensions.football"]);
    expect(result.serviceMapContext.returnedDocIds).toEqual(["service-map.payments-api"]);
    expect(result.drilledDocument.docId).toBe("service-map.payments-api");
    expect(result.httpAuthenticated).toBe(true);
    expect(result.auditEventOperations).toEqual(expect.arrayContaining(["tool_call", "document_lookup"]));
    expect(result.auditEventJson).not.toContain("football suspensions document");
    expect(result.instructions).toContain("npm run demo");
  });
});
