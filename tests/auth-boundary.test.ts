import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";

import { createV1StarterFixtureCorpus } from "../src/fixtures/v1-starter-catalog.js";
import { authenticateCaller, AuthError, protectHttpRuntimeService } from "../src/auth/auth-boundary.js";
import { createHttpRuntimeService } from "../src/transports/http-runtime.js";
import { createStdioRuntimeService } from "../src/transports/stdio-runtime.js";
import { InMemoryPublishedCorpusStore, writePublishedCorpusSnapshot } from "../src/storage/published-corpus-store.js";

const authConfig = {
  issuer: "https://keycloak.example/realms/company",
  audience: "company-context-mcp",
  hmacSecret: "test-secret"
};

function signToken(claims: Record<string, unknown>, secret = authConfig.hmacSecret): string {
  const header = base64UrlJson({ alg: "HS256", typ: "JWT" });
  const payload = base64UrlJson(claims);
  const signature = createHmac("sha256", secret).update(`${header}.${payload}`).digest("base64url");
  return `${header}.${payload}.${signature}`;
}

function base64UrlJson(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

async function preparedStore() {
  const store = new InMemoryPublishedCorpusStore();
  await writePublishedCorpusSnapshot(store, createV1StarterFixtureCorpus());
  return store;
}

describe("Auth Boundary", () => {
  it("accepts trusted gateway identity headers when gateway mode is configured", () => {
    expect(
      authenticateCaller({
        mode: "gateway",
        trustedHeaders: {
          subject: "x-auth-subject",
          displayName: "x-auth-name",
          type: "x-auth-type"
        },
        headers: {
          "x-auth-subject": "user-123",
          "x-auth-name": "A User",
          "x-auth-type": "user"
        }
      })
    ).toEqual({
      subject: "user-123",
      displayName: "A User",
      type: "user"
    });
  });

  it("validates Keycloak JWTs for user and service-account callers", () => {
    const userToken = signToken({
      iss: authConfig.issuer,
      aud: authConfig.audience,
      exp: Math.floor(Date.now() / 1000) + 60,
      sub: "user-123",
      preferred_username: "a.user"
    });
    const serviceToken = signToken({
      iss: authConfig.issuer,
      aud: authConfig.audience,
      exp: Math.floor(Date.now() / 1000) + 60,
      sub: "service-account-context-agent",
      client_id: "context-agent"
    });

    expect(authenticateCaller({ mode: "jwt", ...authConfig, authorization: `Bearer ${userToken}` })).toEqual({
      subject: "user-123",
      displayName: "a.user",
      type: "user"
    });
    expect(authenticateCaller({ mode: "jwt", ...authConfig, authorization: `Bearer ${serviceToken}` })).toEqual({
      subject: "service-account-context-agent",
      displayName: "context-agent",
      type: "service_account"
    });
  });

  it("rejects invalid signature, issuer, audience, and expired JWTs", () => {
    const baseClaims = {
      iss: authConfig.issuer,
      aud: authConfig.audience,
      exp: Math.floor(Date.now() / 1000) + 60,
      sub: "user-123"
    };

    expect(() =>
      authenticateCaller({ mode: "jwt", ...authConfig, authorization: `Bearer ${signToken(baseClaims, "wrong")}` })
    ).toThrow(AuthError);
    expect(() =>
      authenticateCaller({
        mode: "jwt",
        ...authConfig,
        authorization: `Bearer ${signToken({ ...baseClaims, iss: "https://wrong.example" })}`
      })
    ).toThrow("Invalid token issuer.");
    expect(() =>
      authenticateCaller({
        mode: "jwt",
        ...authConfig,
        authorization: `Bearer ${signToken({ ...baseClaims, aud: "wrong-audience" })}`
      })
    ).toThrow("Invalid token audience.");
    expect(() =>
      authenticateCaller({
        mode: "jwt",
        ...authConfig,
        authorization: `Bearer ${signToken({ ...baseClaims, exp: Math.floor(Date.now() / 1000) - 1 })}`
      })
    ).toThrow("Token has expired.");
  });

  it("protects HTTP MCP operations while stdio development mode can remain local-auth disabled", async () => {
    const http = protectHttpRuntimeService(await createHttpRuntimeService({ store: await preparedStore() }), {
      mode: "jwt",
      ...authConfig
    });
    const token = signToken({
      iss: authConfig.issuer,
      aud: authConfig.audience,
      exp: Math.floor(Date.now() / 1000) + 60,
      sub: "user-123"
    });

    expect((await http.handle({ method: "GET", path: "/mcp/tools" })).status).toBe(401);
    expect((await http.handle({ method: "GET", path: "/mcp/tools", headers: { authorization: `Bearer ${token}` } })).status).toBe(
      200
    );

    const stdio = await createStdioRuntimeService({ store: await preparedStore() });
    expect((await stdio.handle({ operation: "tools/list" })).result).toEqual(
      expect.arrayContaining([expect.objectContaining({ name: "get_company_doc" })])
    );
  });
});
