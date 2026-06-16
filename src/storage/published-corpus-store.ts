import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

import type {
  CorpusArtifactReference,
  DocumentCatalog,
  PublishedCorpusSnapshot,
  RootCorpusIndex,
  ToolCatalog,
  ValidationReport
} from "../domain/types.js";
import { hashContent } from "../publish/corpus.js";

export interface PublishedCorpusStore {
  putJson(key: string, value: unknown): Promise<void>;
  getJson(key: string): Promise<unknown>;
}

export class CorpusLoadError extends Error {
  readonly code = "corpus_load_error";

  constructor(message: string) {
    super(message);
    this.name = "CorpusLoadError";
  }
}

export class InMemoryPublishedCorpusStore implements PublishedCorpusStore {
  readonly writeLog: string[] = [];
  private readonly objects = new Map<string, unknown>();

  async putJson(key: string, value: unknown): Promise<void> {
    this.objects.set(key, cloneJson(value));
    this.writeLog.push(key);
  }

  async getJson(key: string): Promise<unknown> {
    if (!this.objects.has(key)) {
      throw new CorpusLoadError(`Missing corpus artifact '${key}'.`);
    }
    return cloneJson(this.objects.get(key));
  }
}

export class S3PublishedCorpusStore implements PublishedCorpusStore {
  constructor(
    private readonly client: S3Client,
    private readonly bucket: string,
    private readonly prefix = ""
  ) {}

  async putJson(key: string, value: unknown): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: this.key(key),
        Body: JSON.stringify(value),
        ContentType: "application/json"
      })
    );
  }

  async getJson(key: string): Promise<unknown> {
    const response = await this.client.send(
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: this.key(key)
      })
    );
    if (!response.Body) {
      throw new CorpusLoadError(`Missing corpus artifact '${key}'.`);
    }
    return JSON.parse(await response.Body.transformToString());
  }

  private key(key: string): string {
    return `${this.prefix}${key}`;
  }
}

export interface WritePublishedCorpusOptions {
  includeHashes?: boolean;
}

export async function writePublishedCorpusSnapshot(
  store: PublishedCorpusStore,
  snapshot: PublishedCorpusSnapshot,
  options: WritePublishedCorpusOptions = {}
): Promise<void> {
  const rootIndex = options.includeHashes ? withArtifactHashes(snapshot) : snapshot.rootIndex;

  await store.putJson(referenceKey(rootIndex.artifacts.buildInformation), snapshot.buildInfo);
  await store.putJson(referenceKey(rootIndex.artifacts.documentCatalog), snapshot.documentCatalog);
  await store.putJson(referenceKey(rootIndex.artifacts.toolCatalog), snapshot.toolCatalog);
  await store.putJson(referenceKey(rootIndex.artifacts.validationReport), snapshot.validationReport);
  for (const [docId, reference] of Object.entries(rootIndex.artifacts.documents)) {
    await store.putJson(referenceKey(reference), snapshot.documentsById[docId]);
  }

  await store.putJson("root-index.json", rootIndex);
}

export class PublishedCorpusLoader {
  private lastKnownGood?: PublishedCorpusSnapshot;

  constructor(private readonly store: PublishedCorpusStore) {}

  async load(): Promise<PublishedCorpusSnapshot> {
    const rootIndex = (await this.store.getJson("root-index.json")) as RootCorpusIndex;
    if (rootIndex.schemaVersion !== 1) {
      throw new CorpusLoadError(`Unsupported corpus schema version '${rootIndex.schemaVersion}'.`);
    }

    const buildInfo = await this.readReferenced(rootIndex.artifacts.buildInformation);
    const documentCatalog = (await this.readReferenced(rootIndex.artifacts.documentCatalog)) as DocumentCatalog;
    const toolCatalog = (await this.readReferenced(rootIndex.artifacts.toolCatalog)) as ToolCatalog;
    const validationReport = (await this.readReferenced(rootIndex.artifacts.validationReport)) as ValidationReport;
    const documentsById: PublishedCorpusSnapshot["documentsById"] = {};

    for (const [docId, reference] of Object.entries(rootIndex.artifacts.documents)) {
      documentsById[docId] = await this.readReferenced(reference);
    }

    const snapshot: PublishedCorpusSnapshot = {
      rootIndex,
      buildInfo: buildInfo as PublishedCorpusSnapshot["buildInfo"],
      documentCatalog,
      toolCatalog,
      validationReport,
      documentsById
    };
    this.lastKnownGood = snapshot;
    return snapshot;
  }

  async reloadPreservingLastKnownGood(): Promise<{
    snapshot: PublishedCorpusSnapshot;
    usedLastKnownGood: boolean;
    error?: Error;
  }> {
    try {
      return {
        snapshot: await this.load(),
        usedLastKnownGood: false
      };
    } catch (error) {
      if (!this.lastKnownGood) {
        throw error;
      }
      return {
        snapshot: this.lastKnownGood,
        usedLastKnownGood: true,
        error: error as Error
      };
    }
  }

  private async readReferenced<T>(reference: string | CorpusArtifactReference): Promise<T> {
    const key = referenceKey(reference);
    const value = await this.store.getJson(key);
    if (typeof reference !== "string" && reference.sha256) {
      const actualHash = hashContent(JSON.stringify(value));
      if (actualHash !== reference.sha256) {
        throw new CorpusLoadError(`Hash mismatch for ${key}.`);
      }
    }
    return value as T;
  }
}

function withArtifactHashes(snapshot: PublishedCorpusSnapshot): RootCorpusIndex {
  const artifact = (key: string, value: unknown): CorpusArtifactReference => ({
    key,
    sha256: hashContent(JSON.stringify(value))
  });

  const documentArtifacts = Object.fromEntries(
    Object.entries(snapshot.rootIndex.artifacts.documents).map(([docId, reference]) => [
      docId,
      artifact(referenceKey(reference), snapshot.documentsById[docId])
    ])
  );

  return {
    ...snapshot.rootIndex,
    artifacts: {
      buildInformation: artifact(referenceKey(snapshot.rootIndex.artifacts.buildInformation), snapshot.buildInfo),
      documentCatalog: artifact(referenceKey(snapshot.rootIndex.artifacts.documentCatalog), snapshot.documentCatalog),
      toolCatalog: artifact(referenceKey(snapshot.rootIndex.artifacts.toolCatalog), snapshot.toolCatalog),
      validationReport: artifact(referenceKey(snapshot.rootIndex.artifacts.validationReport), snapshot.validationReport),
      documents: documentArtifacts
    }
  };
}

function referenceKey(reference: string | CorpusArtifactReference): string {
  return typeof reference === "string" ? reference : reference.key;
}

function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
