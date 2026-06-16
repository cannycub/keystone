import { CompanyContextRuntime } from "../runtime/company-context-runtime.js";
import { PublishedCorpusLoader, type PublishedCorpusStore } from "../storage/published-corpus-store.js";

export type StdioRuntimeRequest =
  | { operation: "tools/list" }
  | { operation: "resources/list" }
  | { operation: "resources/read"; uri: string }
  | { operation: "tools/call"; name: string; arguments?: unknown }
  | { operation: "status" };

export interface StdioRuntimeResponse {
  result: unknown;
}

export interface StdioRuntimeService {
  runtime: CompanyContextRuntime;
  handle(request: StdioRuntimeRequest): Promise<StdioRuntimeResponse>;
}

export interface StdioRuntimeOptions {
  store: PublishedCorpusStore;
}

export async function createStdioRuntimeService(options: StdioRuntimeOptions): Promise<StdioRuntimeService> {
  const runtime = new CompanyContextRuntime(await new PublishedCorpusLoader(options.store).load());

  return {
    runtime,
    async handle(request) {
      switch (request.operation) {
        case "tools/list":
          return { result: runtime.listTools() };
        case "resources/list":
          return { result: runtime.listResources() };
        case "resources/read":
          return { result: runtime.readResource(request.uri) };
        case "tools/call":
          return { result: runtime.callTool(request.name, request.arguments ?? {}) };
        case "status":
          return { result: runtime.getStatus() };
      }
    }
  };
}
