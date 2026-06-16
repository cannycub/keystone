import { describe, expect, it } from "vitest";

import { collectDatadogServiceMaps } from "../src/adapters/datadog-service-catalog.js";
import { publishCorpusSnapshot } from "../src/publish/corpus.js";
import { CompanyContextRuntime, RuntimeValidationError } from "../src/runtime/company-context-runtime.js";
import type { BuildInformation, ToolManifest } from "../src/domain/types.js";

const build: BuildInformation = {
  buildId: "datadog-build",
  publishedAt: "2026-06-16T18:00:00.000Z",
  sourceRevisions: { datadog: "snapshot-2026-06-16" },
  importerVersions: { datadog: "1.0.0" },
  generatorVersions: { serviceMap: "1.0.0" },
  datadogSnapshotAt: "2026-06-16T17:45:00.000Z"
};

const serviceMapManifest: ToolManifest = {
  name: "get_service_map",
  description: "Retrieve generated service-map context.",
  parameter: {
    name: "service",
    description: "Service vocabulary value.",
    allowedValues: ["payments-api"]
  },
  variants: [{ value: "payments-api", documentIds: ["service-map.payments-api"] }]
};

describe("Datadog Service Catalog service-map generation", () => {
  it("collects Datadog snapshot fixtures into generated service-map Source Records", () => {
    const sourceRecords = collectDatadogServiceMaps({
      snapshotId: "snapshot-2026-06-16",
      collectedAt: "2026-06-16T17:45:00.000Z",
      services: [
        {
          service: "Payments API",
          owner: "Team Money",
          dependencies: ["ledger-api", "auth-service"],
          dashboards: ["https://datadog.example/dashboard/payments"],
          runbooks: ["https://runbooks.example/payments"],
          repository: "https://github.example/acme/payments-api",
          onCall: "payments-primary"
        }
      ]
    });

    expect(sourceRecords).toEqual([
      expect.objectContaining({
        kind: "generated_service_map",
        sourceId: "datadog:snapshot-2026-06-16:payments-api",
        docId: "service-map.payments-api",
        title: "Payments API Service Map",
        source: {
          kind: "datadog_service_catalog",
          serviceName: "payments-api",
          snapshotId: "snapshot-2026-06-16"
        }
      })
    ]);
    expect(sourceRecords[0]?.body).toContain("# Payments API Service Map");
    expect(sourceRecords[0]?.body).toContain("- Owner: Team Money");
    expect(sourceRecords[0]?.body).toContain("- ledger-api");
    expect(sourceRecords[0]?.body).toContain("https://datadog.example/dashboard/payments");
    expect(sourceRecords[0]?.body).toContain("https://runbooks.example/payments");
  });

  it("publishes generated service-map documents and returns them through get_service_map", () => {
    const app = new CompanyContextRuntime(
      publishCorpusSnapshot({
        build,
        sourceRecords: collectDatadogServiceMaps({
          snapshotId: "snapshot-2026-06-16",
          collectedAt: "2026-06-16T17:45:00.000Z",
          services: [
            {
              service: "Payments API",
              owner: "Team Money",
              dependencies: ["ledger-api"],
              dashboards: ["https://datadog.example/dashboard/payments"],
              runbooks: ["https://runbooks.example/payments"]
            }
          ]
        }),
        toolManifests: [serviceMapManifest]
      })
    );

    expect(app.listResources()).toContainEqual(
      expect.objectContaining({
        uri: "company-context://documents/service-map.payments-api",
        title: "Payments API Service Map"
      })
    );
    expect(app.callTool("get_service_map", { service: "payments-api" })).toEqual(
      expect.objectContaining({
        selectedVariant: "payments-api",
        returnedDocIds: ["service-map.payments-api"],
        documents: [
          expect.objectContaining({
            docId: "service-map.payments-api",
            body: expect.stringContaining("# Payments API Service Map")
          })
        ]
      })
    );
  });

  it("returns clear missing service behavior through strict service validation", () => {
    const app = new CompanyContextRuntime(
      publishCorpusSnapshot({
        build,
        sourceRecords: collectDatadogServiceMaps({
          snapshotId: "snapshot-2026-06-16",
          collectedAt: "2026-06-16T17:45:00.000Z",
          services: [{ service: "Payments API", owner: "Team Money" }]
        }),
        toolManifests: [serviceMapManifest]
      })
    );

    expect(() => app.callTool("get_service_map", { service: "unknown-service" })).toThrow(RuntimeValidationError);
    expect(() => app.callTool("get_service_map", { service: "unknown-service" })).toThrow(
      "Allowed values: payments-api."
    );
  });
});
