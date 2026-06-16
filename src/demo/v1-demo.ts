import { createHmac } from "node:crypto";
import { fileURLToPath } from "node:url";

import { auditHttpRuntimeService, CapturingAuditSink } from "../audit/audit-events.js";
import { protectHttpRuntimeService } from "../auth/auth-boundary.js";
import type { ContextBundle, PublishedDocumentBlock, RuntimeToolDefinition } from "../domain/types.js";
import { createV1StarterFixtureCorpus } from "../fixtures/v1-starter-catalog.js";
import { InMemoryPublishedCorpusStore, writePublishedCorpusSnapshot } from "../storage/published-corpus-store.js";
import { createHttpRuntimeService } from "../transports/http-runtime.js";

const demoAuth = {
  issuer: "https://keycloak.example/realms/company",
  audience: "company-context-mcp",
  hmacSecret: "demo-secret"
};

export interface V1AcceptanceDemoResult {
  discoveredTools: string[];
  suspensionsContext: ContextBundle;
  serviceMapContext: ContextBundle;
  drilledDocument: PublishedDocumentBlock;
  httpAuthenticated: boolean;
  auditEventOperations: string[];
  auditEventJson: string;
  instructions: string;
}

export async function runV1AcceptanceDemo(): Promise<V1AcceptanceDemoResult> {
  const store = new InMemoryPublishedCorpusStore();
  await writePublishedCorpusSnapshot(store, createV1StarterFixtureCorpus());

  const auditSink = new CapturingAuditSink();
  const httpService = auditHttpRuntimeService(
    protectHttpRuntimeService(await createHttpRuntimeService({ store }), {
      mode: "jwt",
      ...demoAuth
    }),
    auditSink
  );
  const headers = { authorization: `Bearer ${demoToken()}` };

  const toolsResponse = await httpService.handle({ method: "GET", path: "/mcp/tools", headers });
  const discoveredTools = (toolsResponse.body as RuntimeToolDefinition[]).map((tool) => tool.name);

  const suspensionsContext = (
    await httpService.handle({
      method: "POST",
      path: "/mcp/tools/get_suspensions_context",
      headers,
      body: { sport: "football" }
    })
  ).body as ContextBundle;

  const serviceMapContext = (
    await httpService.handle({
      method: "POST",
      path: "/mcp/tools/get_service_map",
      headers,
      body: { service: "payments-api" }
    })
  ).body as ContextBundle;

  const drilledDocument = (
    await httpService.handle({
      method: "POST",
      path: "/mcp/tools/get_company_doc",
      headers,
      body: { doc_id: serviceMapContext.returnedDocIds[0] }
    })
  ).body as PublishedDocumentBlock;

  return {
    discoveredTools,
    suspensionsContext,
    serviceMapContext,
    drilledDocument,
    httpAuthenticated: toolsResponse.status === 200,
    auditEventOperations: auditSink.events.map((event) => event.operation),
    auditEventJson: JSON.stringify(auditSink.events),
    instructions: "Run `npm run demo` from the repository root to execute the v1 acceptance demo."
  };
}

function demoToken(): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(
    JSON.stringify({
      iss: demoAuth.issuer,
      aud: demoAuth.audience,
      exp: Math.floor(Date.now() / 1000) + 60,
      sub: "demo-user",
      preferred_username: "demo-user"
    })
  ).toString("base64url");
  const signature = createHmac("sha256", demoAuth.hmacSecret).update(`${header}.${payload}`).digest("base64url");
  return `${header}.${payload}.${signature}`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const result = await runV1AcceptanceDemo();
  console.log(
    JSON.stringify(
      {
        discoveredTools: result.discoveredTools,
        suspensionsDocIds: result.suspensionsContext.returnedDocIds,
        serviceMapDocIds: result.serviceMapContext.returnedDocIds,
        drilledDocument: result.drilledDocument.docId,
        auditEventOperations: result.auditEventOperations
      },
      null,
      2
    )
  );
}
