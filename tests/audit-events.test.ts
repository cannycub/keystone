import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";

import type { CallerIdentity } from "../src/auth/auth-boundary.js";
import { protectHttpRuntimeService } from "../src/auth/auth-boundary.js";
import { createV1StarterFixtureCorpus } from "../src/fixtures/v1-starter-catalog.js";
import { CapturingAuditSink, auditRuntime, auditHttpRuntimeService } from "../src/audit/audit-events.js";
import { CompanyContextRuntime } from "../src/runtime/company-context-runtime.js";
import { createHttpRuntimeService } from "../src/transports/http-runtime.js";
import { InMemoryPublishedCorpusStore, writePublishedCorpusSnapshot } from "../src/storage/published-corpus-store.js";

const caller: CallerIdentity = {
  subject: "user-123",
  displayName: "A User",
  type: "user"
};

async function preparedStore() {
  const store = new InMemoryPublishedCorpusStore();
  await writePublishedCorpusSnapshot(store, createV1StarterFixtureCorpus());
  return store;
}

function token(): string {
  const claims = {
    iss: "https://keycloak.example/realms/company",
    aud: "company-context-mcp",
    exp: Math.floor(Date.now() / 1000) + 60,
    sub: caller.subject,
    preferred_username: caller.displayName
  };
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");
  const signature = createHmac("sha256", "test-secret").update(`${header}.${payload}`).digest("base64url");
  return `${header}.${payload}.${signature}`;
}

describe("metadata-only Audit Events", () => {
  it("emits metadata-only audit events for tool calls, document lookup, and resource reads", () => {
    const sink = new CapturingAuditSink();
    const runtime = auditRuntime(new CompanyContextRuntime(createV1StarterFixtureCorpus()), sink, caller);

    runtime.callTool("get_service_map", { service: "payments-api" });
    runtime.callTool("get_company_doc", { doc_id: "standards.typescript" });
    runtime.readResource("company-context://documents/suspensions.football");

    expect(sink.events).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          operation: "tool_call",
          caller,
          target: "get_service_map",
          safeArguments: { service: "payments-api" },
          returnedDocIds: ["service-map.payments-api"],
          buildId: "v1-starter-fixture"
        }),
        expect.objectContaining({
          operation: "document_lookup",
          target: "standards.typescript",
          returnedDocIds: ["standards.typescript"]
        }),
        expect.objectContaining({
          operation: "resource_read",
          target: "company-context://documents/suspensions.football",
          returnedDocIds: ["suspensions.football"]
        })
      ])
    );
    expect(JSON.stringify(sink.events)).not.toContain("Use strict TypeScript");
    expect(sink.events.every((event) => typeof event.latencyMs === "number")).toBe(true);
  });

  it("emits audit events for validation failures and auth failures without document bodies", async () => {
    const sink = new CapturingAuditSink();
    const service = auditHttpRuntimeService(
      protectHttpRuntimeService(await createHttpRuntimeService({ store: await preparedStore() }), {
        mode: "jwt",
        issuer: "https://keycloak.example/realms/company",
        audience: "company-context-mcp",
        hmacSecret: "test-secret"
      }),
      sink
    );

    await service.handle({ method: "GET", path: "/mcp/tools" });
    await service.handle({
      method: "POST",
      path: "/mcp/tools/get_service_map",
      headers: { authorization: `Bearer ${token()}` },
      body: { service: "unknown-service" }
    });

    expect(sink.events).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          operation: "auth_failure",
          error: expect.objectContaining({ code: "auth_error" })
        }),
        expect.objectContaining({
          operation: "validation_failure",
          target: "POST /mcp/tools/get_service_map",
          safeArguments: { service: "unknown-service" },
          error: expect.objectContaining({ code: "runtime_validation_error" })
        })
      ])
    );
    expect(JSON.stringify(sink.events)).not.toContain("Football Suspensions Context");
  });
});
