import type { SourceRecord } from "../domain/types.js";

export interface DatadogServiceCatalogRecord {
  service: string;
  owner: string;
  dependencies?: string[];
  dashboards?: string[];
  runbooks?: string[];
  repository?: string;
  onCall?: string;
}

export interface CollectDatadogServiceMapsInput {
  snapshotId: string;
  services: DatadogServiceCatalogRecord[];
  collectedAt: string;
}

export function collectDatadogServiceMaps(input: CollectDatadogServiceMapsInput): SourceRecord[] {
  return input.services.map((serviceRecord) => {
    const canonicalService = canonicalServiceIdentity(serviceRecord.service);
    return {
      kind: "generated_service_map",
      sourceId: `datadog:${input.snapshotId}:${canonicalService}`,
      docId: `service-map.${canonicalService}`,
      title: `${serviceRecord.service} Service Map`,
      body: renderServiceMap(serviceRecord),
      source: {
        kind: "datadog_service_catalog",
        serviceName: canonicalService,
        snapshotId: input.snapshotId
      },
      collectedAt: input.collectedAt
    };
  });
}

export function canonicalServiceIdentity(service: string): string {
  return service
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function renderServiceMap(serviceRecord: DatadogServiceCatalogRecord): string {
  const sections = [
    `# ${serviceRecord.service} Service Map`,
    [
      `- Owner: ${serviceRecord.owner}`,
      serviceRecord.repository ? `- Repository: ${serviceRecord.repository}` : undefined,
      serviceRecord.onCall ? `- On-call: ${serviceRecord.onCall}` : undefined
    ]
      .filter(Boolean)
      .join("\n"),
    renderList("Dependencies", serviceRecord.dependencies),
    renderList("Dashboards", serviceRecord.dashboards),
    renderList("Runbooks", serviceRecord.runbooks)
  ].filter((section) => section.length > 0);

  return sections.join("\n\n");
}

function renderList(title: string, values: string[] = []): string {
  if (values.length === 0) {
    return "";
  }

  return [`## ${title}`, ...values.map((value) => `- ${value}`)].join("\n");
}
