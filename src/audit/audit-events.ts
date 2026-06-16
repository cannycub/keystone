import type { CallerIdentity } from "../auth/auth-boundary.js";
import type { ContextBundle, PublishedDocumentBlock, RuntimeToolResult } from "../domain/types.js";
import type { CompanyContextRuntime } from "../runtime/company-context-runtime.js";
import type { HttpRuntimeRequest, HttpRuntimeResponse, HttpRuntimeService } from "../transports/http-runtime.js";

export type AuditOperation =
  | "tool_call"
  | "resource_read"
  | "document_lookup"
  | "auth_failure"
  | "validation_failure"
  | "runtime_error";

export interface AuditEvent {
  operation: AuditOperation;
  caller?: CallerIdentity;
  target: string;
  safeArguments?: Record<string, unknown>;
  returnedDocIds: string[];
  buildId?: string;
  latencyMs: number;
  error?: {
    code: string;
    message: string;
  };
}

export interface AuditSink {
  emit(event: AuditEvent): void;
}

export class CapturingAuditSink implements AuditSink {
  readonly events: AuditEvent[] = [];

  emit(event: AuditEvent): void {
    this.events.push(event);
  }
}

export class StdoutAuditSink implements AuditSink {
  emit(event: AuditEvent): void {
    console.log(JSON.stringify(event));
  }
}

export function auditRuntime(
  runtime: CompanyContextRuntime,
  sink: AuditSink,
  caller: CallerIdentity
): CompanyContextRuntime {
  return new Proxy(runtime, {
    get(target, property, receiver) {
      if (property === "callTool") {
        return (name: string, args: unknown) => auditCallTool(target, sink, caller, name, args);
      }
      if (property === "readResource") {
        return (resourceUri: string) => auditReadResource(target, sink, caller, resourceUri);
      }
      if (property === "getCompanyDoc") {
        return (docId: string) => auditGetCompanyDoc(target, sink, caller, docId);
      }
      return Reflect.get(target, property, receiver);
    }
  });
}

export function auditHttpRuntimeService(service: HttpRuntimeService, sink: AuditSink): HttpRuntimeService {
  return {
    runtime: service.runtime,
    async handle(request: HttpRuntimeRequest): Promise<HttpRuntimeResponse> {
      const started = Date.now();
      const response = await service.handle(request);
      if (response.status === 401) {
        sink.emit(withSafeArguments({
          operation: "auth_failure",
          target: `${request.method} ${request.path}`,
          returnedDocIds: [],
          latencyMs: Date.now() - started,
          error: {
            code: "auth_error",
            message: errorMessage(response.body)
          }
        }, request.body));
      } else if (isErrorResponse(response.body)) {
        sink.emit(withSafeArguments({
          operation: "validation_failure",
          target: `${request.method} ${request.path}`,
          returnedDocIds: [],
          buildId: service.runtime.getStatus().buildId,
          latencyMs: Date.now() - started,
          error: response.body.error
        }, request.body));
      } else if (response.status >= 200 && response.status < 300) {
        const event = successEventFromHttpResponse(service.runtime.getStatus().buildId, request, response, Date.now() - started);
        if (event) {
          sink.emit(event);
        }
      }

      return response;
    }
  };
}

function auditCallTool(
  runtime: CompanyContextRuntime,
  sink: AuditSink,
  caller: CallerIdentity,
  name: string,
  args: unknown
): RuntimeToolResult {
  const started = Date.now();
  try {
    const result = runtime.callTool(name, args);
    sink.emit(withSafeArguments({
      operation: name === "get_company_doc" ? "document_lookup" : "tool_call",
      caller,
      target: name === "get_company_doc" ? String((args as { doc_id?: unknown }).doc_id ?? "") : name,
      returnedDocIds: returnedDocIds(result),
      buildId: runtime.getStatus().buildId,
      latencyMs: Date.now() - started
    }, args));
    return result;
  } catch (error) {
    sink.emit(withSafeArguments({
      operation: "validation_failure",
      caller,
      target: name,
      returnedDocIds: [],
      buildId: runtime.getStatus().buildId,
      latencyMs: Date.now() - started,
      error: serializeError(error)
    }, args));
    throw error;
  }
}

function auditReadResource(
  runtime: CompanyContextRuntime,
  sink: AuditSink,
  caller: CallerIdentity,
  resourceUri: string
): PublishedDocumentBlock {
  const started = Date.now();
  try {
    const result = runtime.readResource(resourceUri);
    sink.emit({
      operation: "resource_read",
      caller,
      target: resourceUri,
      returnedDocIds: [result.docId],
      buildId: runtime.getStatus().buildId,
      latencyMs: Date.now() - started
    });
    return result;
  } catch (error) {
    sink.emit({
      operation: "runtime_error",
      caller,
      target: resourceUri,
      returnedDocIds: [],
      buildId: runtime.getStatus().buildId,
      latencyMs: Date.now() - started,
      error: serializeError(error)
    });
    throw error;
  }
}

function auditGetCompanyDoc(
  runtime: CompanyContextRuntime,
  sink: AuditSink,
  caller: CallerIdentity,
  docId: string
): PublishedDocumentBlock {
  const started = Date.now();
  try {
    const result = runtime.getCompanyDoc(docId);
    sink.emit({
      operation: "document_lookup",
      caller,
      target: docId,
      returnedDocIds: [result.docId],
      buildId: runtime.getStatus().buildId,
      latencyMs: Date.now() - started
    });
    return result;
  } catch (error) {
    sink.emit({
      operation: "runtime_error",
      caller,
      target: docId,
      returnedDocIds: [],
      buildId: runtime.getStatus().buildId,
      latencyMs: Date.now() - started,
      error: serializeError(error)
    });
    throw error;
  }
}

function returnedDocIds(result: RuntimeToolResult): string[] {
  if (isContextBundle(result)) {
    return result.returnedDocIds;
  }

  return [result.docId];
}

function successEventFromHttpResponse(
  buildId: string,
  request: HttpRuntimeRequest,
  response: HttpRuntimeResponse,
  latencyMs: number
): AuditEvent | undefined {
  if (request.method === "POST" && request.path.startsWith("/mcp/tools/")) {
    const toolName = request.path.slice("/mcp/tools/".length);
    const event = withSafeArguments(
      {
        operation: toolName === "get_company_doc" ? "document_lookup" : "tool_call",
        target: toolName === "get_company_doc" ? documentLookupTarget(response.body) : toolName,
        returnedDocIds: docIdsFromResponseBody(response.body),
        buildId,
        latencyMs
      },
      request.body
    );
    return withCaller(event, callerFromBody(response.body));
  }

  if (request.method === "GET" && request.path.startsWith("/mcp/resources/")) {
    const event: AuditEvent = {
      operation: "resource_read",
      target: decodeURIComponent(request.path.slice("/mcp/resources/".length)),
      returnedDocIds: docIdsFromResponseBody(response.body),
      buildId,
      latencyMs
    };
    return withCaller(event, callerFromBody(response.body));
  }

  return undefined;
}

function docIdsFromResponseBody(body: unknown): string[] {
  if (!body || typeof body !== "object") {
    return [];
  }
  const maybeBundle = body as { returnedDocIds?: unknown; docId?: unknown };
  if (Array.isArray(maybeBundle.returnedDocIds)) {
    return maybeBundle.returnedDocIds.filter((value): value is string => typeof value === "string");
  }
  return typeof maybeBundle.docId === "string" ? [maybeBundle.docId] : [];
}

function documentLookupTarget(body: unknown): string {
  const docIds = docIdsFromResponseBody(body);
  return docIds[0] ?? "unknown";
}

function callerFromBody(body: unknown): CallerIdentity | undefined {
  if (!body || typeof body !== "object" || !("caller" in body)) {
    return undefined;
  }
  return (body as { caller?: CallerIdentity }).caller;
}

function withCaller(event: AuditEvent, caller: CallerIdentity | undefined): AuditEvent {
  return caller ? { ...event, caller } : event;
}

function isContextBundle(result: RuntimeToolResult): result is ContextBundle {
  return "returnedDocIds" in result;
}

function safeArguments(args: unknown): Record<string, unknown> | undefined {
  if (!args || typeof args !== "object" || Array.isArray(args)) {
    return undefined;
  }

  return Object.fromEntries(
    Object.entries(args).filter(([, value]) => typeof value === "string" || typeof value === "number" || typeof value === "boolean")
  );
}

function withSafeArguments(event: Omit<AuditEvent, "safeArguments">, args: unknown): AuditEvent {
  const safe = safeArguments(args);
  return safe ? { ...event, safeArguments: safe } : event;
}

function serializeError(error: unknown): { code: string; message: string } {
  if (error instanceof Error) {
    const code = "code" in error && typeof error.code === "string" ? error.code : error.name;
    return { code, message: error.message };
  }

  return { code: "unknown_error", message: String(error) };
}

function isErrorResponse(body: unknown): body is { error: { code: string; message: string } } {
  return (
    !!body &&
    typeof body === "object" &&
    "error" in body &&
    typeof (body as { error?: unknown }).error === "object"
  );
}

function errorMessage(body: unknown): string {
  if (body && typeof body === "object" && "message" in body && typeof (body as { message?: unknown }).message === "string") {
    return (body as { message: string }).message;
  }
  return "Authentication failed.";
}
