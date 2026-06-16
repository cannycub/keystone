import { describe, expect, it } from "vitest";

import { createV1StarterFixtureCorpus } from "../src/fixtures/v1-starter-catalog.js";
import {
  CorpusLoadError,
  InMemoryPublishedCorpusStore,
  PublishedCorpusLoader,
  writePublishedCorpusSnapshot
} from "../src/storage/published-corpus-store.js";

describe("Published Corpus Snapshot storage", () => {
  it("writes leaf artifacts before Root Corpus Index and loads by root index", async () => {
    const store = new InMemoryPublishedCorpusStore();
    const snapshot = createV1StarterFixtureCorpus();

    await writePublishedCorpusSnapshot(store, snapshot);

    expect(store.writeLog.at(-1)).toBe("root-index.json");
    expect(store.writeLog).toEqual(
      expect.arrayContaining(["build-info.json", "document-catalog.json", "tool-catalog.json", "validation-report.json"])
    );

    const loaded = await new PublishedCorpusLoader(store).load();
    expect(loaded.rootIndex).toEqual(snapshot.rootIndex);
    expect(loaded.documentCatalog.documents).toHaveLength(snapshot.documentCatalog.documents.length);
    expect(loaded.toolCatalog.tools.map((tool) => tool.name)).toContain("get_service_map");
  });

  it("rejects missing artifacts, unsupported schema versions, and hash mismatches", async () => {
    const snapshot = createV1StarterFixtureCorpus();
    const missingStore = new InMemoryPublishedCorpusStore();
    await missingStore.putJson("root-index.json", snapshot.rootIndex);

    await expect(new PublishedCorpusLoader(missingStore).load()).rejects.toThrow(CorpusLoadError);
    await expect(new PublishedCorpusLoader(missingStore).load()).rejects.toThrow("Missing corpus artifact");

    const unsupportedStore = new InMemoryPublishedCorpusStore();
    await writePublishedCorpusSnapshot(unsupportedStore, snapshot);
    await unsupportedStore.putJson("root-index.json", { ...snapshot.rootIndex, schemaVersion: 999 });
    await expect(new PublishedCorpusLoader(unsupportedStore).load()).rejects.toThrow("Unsupported corpus schema version");

    const hashStore = new InMemoryPublishedCorpusStore();
    await writePublishedCorpusSnapshot(hashStore, snapshot, { includeHashes: true });
    await hashStore.putJson("document-catalog.json", { documents: [] });
    await expect(new PublishedCorpusLoader(hashStore).load()).rejects.toThrow("Hash mismatch for document-catalog.json");
  });

  it("preserves the last known good snapshot when reload fails", async () => {
    const store = new InMemoryPublishedCorpusStore();
    const snapshot = createV1StarterFixtureCorpus();
    await writePublishedCorpusSnapshot(store, snapshot);

    const loader = new PublishedCorpusLoader(store);
    expect((await loader.load()).buildInfo.buildId).toBe("v1-starter-fixture");

    await store.putJson("root-index.json", { ...snapshot.rootIndex, schemaVersion: 999 });
    const reloaded = await loader.reloadPreservingLastKnownGood();

    expect(reloaded.snapshot.buildInfo.buildId).toBe("v1-starter-fixture");
    expect(reloaded.usedLastKnownGood).toBe(true);
    expect(reloaded.error).toBeInstanceOf(CorpusLoadError);
  });
});
