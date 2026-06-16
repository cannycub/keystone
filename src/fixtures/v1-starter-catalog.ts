import { collectDatadogServiceMaps } from "../adapters/datadog-service-catalog.js";
import { collectGitAuthoredMarkdown } from "../adapters/git-authored-markdown.js";
import type { BuildInformation, PublishedCorpusSnapshot, ToolManifest } from "../domain/types.js";
import { publishCorpusSnapshot } from "../publish/corpus.js";

export function createV1StarterFixtureCorpus(): PublishedCorpusSnapshot {
  const build: BuildInformation = {
    buildId: "v1-starter-fixture",
    publishedAt: "2026-06-16T18:00:00.000Z",
    sourceRevisions: {
      git: "fixture-git",
      datadog: "fixture-datadog"
    },
    importerVersions: {
      gitAuthoredMarkdown: "1.0.0",
      datadog: "1.0.0"
    },
    generatorVersions: {
      serviceMap: "1.0.0"
    },
    datadogSnapshotAt: "2026-06-16T17:45:00.000Z"
  };

  const authoredDocs = collectGitAuthoredMarkdown({
    collectedAt: "2026-06-16T17:50:00.000Z",
    files: [
      {
        path: "standards/typescript.md",
        content:
          "---\ndoc_id: standards.typescript\ntitle: TypeScript Standards\n---\n# TypeScript Standards\n\nUse strict TypeScript for Company Context MCP code."
      },
      {
        path: "deployment/payments-api.md",
        content:
          "---\ndoc_id: deployment.payments-api\ntitle: Payments API Deployment\n---\n# Payments API Deployment\n\nDeploy payments-api through the reviewed release workflow."
      },
      {
        path: "design/payments-api.md",
        content:
          "---\ndoc_id: design.payments-api\ntitle: Payments API Design\n---\n# Payments API Design\n\nPayments API owns payment orchestration and ledger integration."
      },
      {
        path: "suspensions/football.md",
        content:
          "---\ndoc_id: suspensions.football\ntitle: Football Suspensions Context\n---\n# Football Suspensions Context\n\nUse this football suspensions document for sport-specific suspension rules."
      }
    ]
  });

  const serviceMapDocs = collectDatadogServiceMaps({
    snapshotId: "fixture-datadog",
    collectedAt: "2026-06-16T17:45:00.000Z",
    services: [
      {
        service: "Payments API",
        owner: "Team Money",
        dependencies: ["ledger-api", "auth-service"],
        dashboards: ["https://datadog.example/dashboard/payments"],
        runbooks: ["https://runbooks.example/payments"],
        repository: "https://github.example/acme/payments-api"
      }
    ]
  });

  return publishCorpusSnapshot({
    build,
    sourceRecords: [...authoredDocs, ...serviceMapDocs],
    toolManifests: starterToolManifests()
  });
}

export function starterToolManifests(): ToolManifest[] {
  return [
    {
      name: "get_coding_standards",
      description: "Retrieve coding standards for a strict stack value.",
      parameter: {
        name: "stack",
        description: "Technology stack vocabulary value.",
        allowedValues: ["typescript"]
      },
      variants: [{ value: "typescript", documentIds: ["standards.typescript"] }]
    },
    {
      name: "get_deployment_process",
      description: "Retrieve deployment process context for a strict service value.",
      parameter: {
        name: "service",
        description: "Service vocabulary value.",
        allowedValues: ["payments-api"]
      },
      variants: [{ value: "payments-api", documentIds: ["deployment.payments-api"] }]
    },
    {
      name: "get_service_design",
      description: "Retrieve service design context for a strict service value.",
      parameter: {
        name: "service",
        description: "Service vocabulary value.",
        allowedValues: ["payments-api"]
      },
      variants: [{ value: "payments-api", documentIds: ["design.payments-api"] }]
    },
    {
      name: "get_service_map",
      description: "Retrieve generated service-map context for a strict service value.",
      parameter: {
        name: "service",
        description: "Service vocabulary value.",
        allowedValues: ["payments-api"]
      },
      variants: [{ value: "payments-api", documentIds: ["service-map.payments-api"] }]
    },
    {
      name: "get_suspensions_context",
      description: "Retrieve suspensions context for a strict sport value.",
      parameter: {
        name: "sport",
        description: "Sport vocabulary value.",
        allowedValues: ["football"]
      },
      variants: [{ value: "football", documentIds: ["suspensions.football"] }]
    }
  ];
}
