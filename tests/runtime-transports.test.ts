import { describe, expect, it } from "vitest";

import { createV1StarterFixtureCorpus } from "../src/fixtures/v1-starter-catalog.js";
import { createHttpRuntimeService } from "../src/transports/http-runtime.js";
import { createStdioRuntimeService } from "../src/transports/stdio-runtime.js";
import { InMemoryPublishedCorpusStore, writePublishedCorpusSnapshot } from "../src/storage/published-corpus-store.js";

async function preparedStore() {
  const store = new InMemoryPublishedCorpusStore();
  await writePublishedCorpusSnapshot(store, createV1StarterFixtureCorpus());
  return store;
}

describe("HTTP and stdio MCP Runtime surfaces", () => {
  it("serves tool discovery, resources, direct document lookup, and Context Tool calls over HTTP mode", async () => {
    const service = await createHttpRuntimeService({ store: await preparedStore() });

    expect((await service.handle({ method: "GET", path: "/mcp/tools" })).body).toEqual(
      expect.arrayContaining([expect.objectContaining({ name: "get_service_map" })])
    );
    expect((await service.handle({ method: "GET", path: "/mcp/resources" })).body).toEqual(
      expect.arrayContaining([expect.objectContaining({ uri: "company-context://documents/service-map.payments-api" })])
    );
    expect(
      (
        await service.handle({
          method: "POST",
          path: "/mcp/tools/get_company_doc",
          body: { doc_id: "standards.typescript" }
        })
      ).body
    ).toEqual(expect.objectContaining({ docId: "standards.typescript" }));
    expect(
      (
        await service.handle({
          method: "POST",
          path: "/mcp/tools/get_service_map",
          body: { service: "payments-api" }
        })
      ).body
    ).toEqual(expect.objectContaining({ returnedDocIds: ["service-map.payments-api"] }));
  });

  it("serves equivalent runtime behavior over stdio development mode", async () => {
    const service = await createStdioRuntimeService({ store: await preparedStore() });

    expect((await service.handle({ operation: "tools/list" })).result).toEqual(
      expect.arrayContaining([expect.objectContaining({ name: "get_suspensions_context" })])
    );
    expect((await service.handle({ operation: "resources/list" })).result).toEqual(
      expect.arrayContaining([expect.objectContaining({ uri: "company-context://documents/suspensions.football" })])
    );
    expect(
      (
        await service.handle({
          operation: "tools/call",
          name: "get_suspensions_context",
          arguments: { sport: "football" }
        })
      ).result
    ).toEqual(expect.objectContaining({ returnedDocIds: ["suspensions.football"] }));
    expect(
      (
        await service.handle({
          operation: "resources/read",
          uri: "company-context://documents/suspensions.football"
        })
      ).result
    ).toEqual(expect.objectContaining({ docId: "suspensions.football" }));
  });
});
