import { createHmac, timingSafeEqual } from "node:crypto";

import type { HttpRuntimeRequest, HttpRuntimeResponse, HttpRuntimeService } from "../transports/http-runtime.js";

export interface CallerIdentity {
  subject: string;
  displayName: string;
  type: "user" | "service_account";
}

export type AuthConfig =
  | {
      mode: "gateway";
      trustedHeaders: {
        subject: string;
        displayName?: string;
        type?: string;
      };
      headers: Record<string, string | undefined>;
    }
  | {
      mode: "jwt";
      issuer: string;
      audience: string;
      hmacSecret: string;
      authorization?: string;
    };

export class AuthError extends Error {
  readonly code = "auth_error";

  constructor(message: string) {
    super(message);
    this.name = "AuthError";
  }
}

export function authenticateCaller(config: AuthConfig): CallerIdentity {
  if (config.mode === "gateway") {
    return authenticateGatewayCaller(config);
  }

  return authenticateJwtCaller(config);
}

export function protectHttpRuntimeService(
  service: HttpRuntimeService,
  config: Omit<Extract<AuthConfig, { mode: "jwt" }>, "authorization"> | Omit<Extract<AuthConfig, { mode: "gateway" }>, "headers">
): HttpRuntimeService {
  return {
    runtime: service.runtime,
    async handle(request: HttpRuntimeRequest): Promise<HttpRuntimeResponse> {
      try {
        const caller =
          config.mode === "jwt"
            ? authenticateCaller(jwtConfigWithAuthorization(config, request.headers?.authorization))
            : authenticateCaller({
                ...config,
                headers: request.headers ?? {}
              });

        const response = await service.handle(request);
        return {
          ...response,
          body: attachCallerMetadata(response.body, caller)
        };
      } catch (error) {
        if (error instanceof AuthError) {
          return {
            status: 401,
            body: { error: error.code, message: error.message }
          };
        }
        throw error;
      }
    }
  };
}

function jwtConfigWithAuthorization(
  config: Omit<Extract<AuthConfig, { mode: "jwt" }>, "authorization">,
  authorization: string | undefined
): Extract<AuthConfig, { mode: "jwt" }> {
  return authorization ? { ...config, authorization } : config;
}

function authenticateGatewayCaller(config: Extract<AuthConfig, { mode: "gateway" }>): CallerIdentity {
  const subject = config.headers[config.trustedHeaders.subject];
  if (!subject) {
    throw new AuthError("Missing trusted caller identity header.");
  }

  const rawType = config.trustedHeaders.type ? config.headers[config.trustedHeaders.type] : undefined;
  return {
    subject,
    displayName: (config.trustedHeaders.displayName && config.headers[config.trustedHeaders.displayName]) || subject,
    type: rawType === "service_account" ? "service_account" : "user"
  };
}

function authenticateJwtCaller(config: Extract<AuthConfig, { mode: "jwt" }>): CallerIdentity {
  const token = bearerToken(config.authorization);
  const [encodedHeader, encodedPayload, signature] = token.split(".");
  if (!encodedHeader || !encodedPayload || !signature) {
    throw new AuthError("Malformed bearer token.");
  }

  const header = parseBase64UrlJson(encodedHeader) as { alg?: string };
  if (header.alg !== "HS256") {
    throw new AuthError("Unsupported token signature algorithm.");
  }

  const expectedSignature = createHmac("sha256", config.hmacSecret)
    .update(`${encodedHeader}.${encodedPayload}`)
    .digest("base64url");
  if (!safeEqual(signature, expectedSignature)) {
    throw new AuthError("Invalid token signature.");
  }

  const claims = parseBase64UrlJson(encodedPayload) as Record<string, unknown>;
  if (claims.iss !== config.issuer) {
    throw new AuthError("Invalid token issuer.");
  }
  if (!audienceMatches(claims.aud, config.audience)) {
    throw new AuthError("Invalid token audience.");
  }
  if (typeof claims.exp !== "number" || claims.exp <= Math.floor(Date.now() / 1000)) {
    throw new AuthError("Token has expired.");
  }
  if (typeof claims.sub !== "string" || claims.sub.length === 0) {
    throw new AuthError("Token is missing subject.");
  }

  const clientId = typeof claims.client_id === "string" ? claims.client_id : undefined;
  const preferredUsername = typeof claims.preferred_username === "string" ? claims.preferred_username : undefined;
  return {
    subject: claims.sub,
    displayName: preferredUsername ?? clientId ?? claims.sub,
    type: clientId || claims.sub.startsWith("service-account-") ? "service_account" : "user"
  };
}

function bearerToken(authorization: string | undefined): string {
  if (!authorization?.startsWith("Bearer ")) {
    throw new AuthError("Missing bearer token.");
  }

  return authorization.slice("Bearer ".length);
}

function parseBase64UrlJson(value: string): unknown {
  try {
    return JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
  } catch {
    throw new AuthError("Malformed bearer token.");
  }
}

function audienceMatches(value: unknown, expected: string): boolean {
  return value === expected || (Array.isArray(value) && value.includes(expected));
}

function safeEqual(actual: string, expected: string): boolean {
  const actualBuffer = Buffer.from(actual);
  const expectedBuffer = Buffer.from(expected);
  return actualBuffer.length === expectedBuffer.length && timingSafeEqual(actualBuffer, expectedBuffer);
}

function attachCallerMetadata(body: unknown, caller: CallerIdentity): unknown {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return body;
  }

  return {
    ...body,
    caller
  };
}
