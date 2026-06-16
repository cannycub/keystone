import { CompanyContextRuntime } from "../runtime/company-context-runtime.js";
import { RuntimeValidationError } from "../runtime/company-context-runtime.js";
import { PublishedCorpusLoader, type PublishedCorpusStore } from "../storage/published-corpus-store.js";

export interface HttpRuntimeRequest {
  method: "GET" | "POST";
  path: string;
  body?: unknown;
  headers?: Record<string, string>;
}

export interface HttpRuntimeResponse {
  status: number;
  body: unknown;
}

export interface RuntimeTransportOptions {
  store: PublishedCorpusStore;
}

export interface HttpRuntimeService {
  runtime: CompanyContextRuntime;
  handle(request: HttpRuntimeRequest): Promise<HttpRuntimeResponse>;
}

export async function createHttpRuntimeService(options: RuntimeTransportOptions): Promise<HttpRuntimeService> {
  const runtime = new CompanyContextRuntime(await new PublishedCorpusLoader(options.store).load());

  return {
    runtime,
    async handle(request) {
      if (request.method === "GET" && request.path === "/mcp/tools") {
        return ok(runtime.listTools());
      }
      if (request.method === "GET" && request.path === "/mcp/resources") {
        return ok(runtime.listResources());
      }
      if (request.method === "GET" && request.path.startsWith("/mcp/resources/")) {
        const uri = decodeURIComponent(request.path.slice("/mcp/resources/".length));
        return captureRuntimeErrors(() => runtime.readResource(uri));
      }
      if (request.method === "POST" && request.path.startsWith("/mcp/tools/")) {
        const toolName = request.path.slice("/mcp/tools/".length);
        return captureRuntimeErrors(() => runtime.callTool(toolName, request.body ?? {}));
      }
      if (request.method === "GET" && request.path === "/mcp/status") {
        return ok(runtime.getStatus());
      }

      return {
        status: 404,
        body: { error: "not_found", message: `No HTTP MCP route for ${request.method} ${request.path}.` }
      };
    }
  };
}

function ok(body: unknown): HttpRuntimeResponse {
  return { status: 200, body };
}

function captureRuntimeErrors(operation: () => unknown): HttpRuntimeResponse {
  try {
    return ok(operation());
  } catch (error) {
    if (error instanceof RuntimeValidationError || error instanceof Error) {
      const code = "code" in error && typeof error.code === "string" ? error.code : error.name;
      return {
        status: 400,
        body: {
          error: {
            code,
            message: error.message
          }
        }
      };
    }
    throw error;
  }
}
