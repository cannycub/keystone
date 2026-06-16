import type {
  PublishedCorpusSnapshot,
  PublishedDocument,
  PublishedDocumentBlock,
  ResourceDescriptor,
  RuntimeToolDefinition
} from "../domain/types.js";

export class DocumentNotFoundError extends Error {
  readonly code = "document_not_found";

  constructor(docId: string) {
    super(`Published Document '${docId}' was not found or is inactive.`);
    this.name = "DocumentNotFoundError";
  }
}

export class RuntimeValidationError extends Error {
  readonly code = "runtime_validation_error";

  constructor(message: string) {
    super(message);
    this.name = "RuntimeValidationError";
  }
}

export class CompanyContextRuntime {
  constructor(private readonly snapshot: PublishedCorpusSnapshot) {}

  listResources(): ResourceDescriptor[] {
    return this.snapshot.documentCatalog.documents.map((entry) => ({
      uri: entry.resourceUri,
      name: entry.title,
      title: entry.title,
      mimeType: "text/markdown",
      metadata: {
        docId: entry.docId,
        source: entry.source,
        buildId: this.snapshot.buildInfo.buildId
      }
    }));
  }

  readResource(resourceUri: string): PublishedDocumentBlock {
    const docId = this.docIdFromResourceUri(resourceUri);
    return this.getCompanyDoc(docId);
  }

  getCompanyDoc(docId: string): PublishedDocumentBlock {
    const document = this.snapshot.documentsById[docId];
    if (!document) {
      throw new DocumentNotFoundError(docId);
    }

    return toDocumentBlock(document);
  }

  listTools(): RuntimeToolDefinition[] {
    return [getCompanyDocToolDefinition()];
  }

  callTool(name: string, args: unknown): PublishedDocumentBlock {
    if (name !== "get_company_doc") {
      throw new RuntimeValidationError(`Unknown tool '${name}'.`);
    }

    const docId = this.validateGetCompanyDocArgs(args);
    return this.getCompanyDoc(docId);
  }

  private docIdFromResourceUri(resourceUri: string): string {
    const prefix = "company-context://documents/";
    if (!resourceUri.startsWith(prefix)) {
      throw new RuntimeValidationError(`Resource URI '${resourceUri}' is not a Company Context document URI.`);
    }

    const encodedDocId = resourceUri.slice(prefix.length);
    if (!encodedDocId) {
      throw new RuntimeValidationError("Resource URI is missing a Document Identity.");
    }

    return decodeURIComponent(encodedDocId);
  }

  private validateGetCompanyDocArgs(args: unknown): string {
    if (!args || typeof args !== "object" || Array.isArray(args)) {
      throw new RuntimeValidationError("get_company_doc requires an object argument with doc_id.");
    }

    const entries = Object.entries(args);
    if (entries.length !== 1 || !("doc_id" in args)) {
      throw new RuntimeValidationError("get_company_doc accepts exactly one argument: doc_id.");
    }

    const docId = (args as { doc_id: unknown }).doc_id;
    if (typeof docId !== "string" || docId.length === 0) {
      throw new RuntimeValidationError("get_company_doc doc_id must be a non-empty string.");
    }

    return docId;
  }
}

function toDocumentBlock(document: PublishedDocument): PublishedDocumentBlock {
  return {
    docId: document.docId,
    title: document.title,
    resourceUri: document.resourceUri,
    source: document.source,
    tokenCount: document.tokenCount,
    contentHash: document.contentHash,
    body: document.body
  };
}

function getCompanyDocToolDefinition(): RuntimeToolDefinition {
  return {
    name: "get_company_doc",
    description: "Retrieve any active Published Document by Document Identity.",
    inputSchema: {
      type: "object",
      required: ["doc_id"],
      additionalProperties: false,
      properties: {
        doc_id: {
          type: "string",
          description: "The stable Document Identity of the Published Document to retrieve."
        }
      }
    }
  };
}
