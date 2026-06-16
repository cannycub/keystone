import type {
  ManifestRetrievalProfile,
  PublishedDocument,
  ToolManifest,
  ToolManifestVariant,
  ValidationDiagnostic
} from "../domain/types.js";

const APPROVED_STARTER_TOOL_NAMES = new Set([
  "get_coding_standards",
  "get_deployment_process",
  "get_service_design",
  "get_service_map",
  "get_suspensions_context"
]);

export function compileToolManifests(
  manifests: ToolManifest[],
  documentsById: Record<string, PublishedDocument>,
  diagnostics: ValidationDiagnostic[]
): ManifestRetrievalProfile[] {
  const profiles: ManifestRetrievalProfile[] = [];

  for (const manifest of manifests) {
    const manifestLevelDiagnostics = validateManifestShape(manifest);
    diagnostics.push(...manifestLevelDiagnostics);

    if (manifestLevelDiagnostics.some((diagnostic) => diagnostic.activationEffect === "held_back")) {
      continue;
    }

    const activeVariants = activeManifestVariants(manifest, documentsById, diagnostics);
    if (activeVariants.length === 0) {
      diagnostics.push({
        subject: { kind: "tool_manifest", id: manifest.name },
        severity: "error",
        code: "context_tool_has_no_active_variants",
        message: `Context Tool '${manifest.name}' has no active Variants.`,
        activationEffect: "held_back"
      });
      continue;
    }

    const activeAllowedValues = activeVariants.map((variant) => variant.value);
    const profile: ManifestRetrievalProfile = {
      name: manifest.name,
      description: manifest.description,
      parameter: {
        ...manifest.parameter,
        allowedValues: activeAllowedValues
      },
      variants: activeVariants.map((variant) => ({
        ...variant,
        documentIds: variant.documentIds
      })),
      inputSchema: strictEnumInputSchema(manifest.parameter.name, manifest.parameter.description, activeAllowedValues),
      active: true
    };

    profiles.push(profile);
    diagnostics.push({
      subject: { kind: "tool_manifest", id: manifest.name },
      severity: "info",
      code: "context_tool_active",
      message: `Context Tool '${manifest.name}' is active.`,
      activationEffect: "active"
    });
  }

  return profiles;
}

export function strictEnumInputSchema(name: string, description: string, allowedValues: string[]): Record<string, unknown> {
  return {
    type: "object",
    required: [name],
    additionalProperties: false,
    properties: {
      [name]: {
        type: "string",
        description,
        enum: allowedValues
      }
    }
  };
}

function validateManifestShape(manifest: ToolManifest): ValidationDiagnostic[] {
  const diagnostics: ValidationDiagnostic[] = [];

  if (!isApprovedToolName(manifest.name)) {
    diagnostics.push({
      subject: { kind: "tool_manifest", id: manifest.name },
      severity: "error",
      code: "invalid_context_tool_name",
      message: `Context Tool '${manifest.name}' must use get_<topic>_context or an approved starter tool name.`,
      activationEffect: "held_back"
    });
  }

  const variantValues = new Set(manifest.variants.map((variant) => variant.value));
  const allowedValues = new Set(manifest.parameter.allowedValues);

  for (const allowedValue of allowedValues) {
    if (!variantValues.has(allowedValue)) {
      diagnostics.push({
        subject: { kind: "tool_manifest", id: manifest.name },
        severity: "error",
        code: "missing_variant_for_enum_value",
        message: `Context Tool '${manifest.name}' is missing a Variant for '${allowedValue}'.`,
        dependency: { kind: "strict_enum_parameter", id: manifest.parameter.name, value: allowedValue },
        activationEffect: "held_back"
      });
    }
  }

  for (const variant of manifest.variants) {
    if (!allowedValues.has(variant.value)) {
      diagnostics.push({
        subject: { kind: "tool_variant", id: `${manifest.name}:${variant.value}` },
        severity: "error",
        code: "variant_value_not_allowed",
        message: `Variant '${variant.value}' is not listed in the strict enum parameter '${manifest.parameter.name}'.`,
        dependency: { kind: "strict_enum_parameter", id: manifest.parameter.name },
        activationEffect: "held_back"
      });
    }

  }

  return diagnostics;
}

function activeManifestVariants(
  manifest: ToolManifest,
  documentsById: Record<string, PublishedDocument>,
  diagnostics: ValidationDiagnostic[]
): ToolManifestVariant[] {
  const activeVariants: ToolManifestVariant[] = [];

  for (const variant of manifest.variants) {
    const beforeCount = diagnostics.length;
    validateVariantDocuments(manifest.name, variant, documentsById, diagnostics);
    validateVariantTokenBudget(manifest, variant, documentsById, diagnostics);
    const variantDiagnostics = diagnostics.slice(beforeCount);
    if (!variantDiagnostics.some((diagnostic) => diagnostic.activationEffect === "held_back")) {
      activeVariants.push(variant);
    }
  }

  return activeVariants;
}

function validateVariantDocuments(
  toolName: string,
  variant: ToolManifestVariant,
  documentsById: Record<string, PublishedDocument>,
  diagnostics: ValidationDiagnostic[]
): void {
  for (const docId of variant.documentIds) {
    if (!documentsById[docId]) {
      diagnostics.push({
        subject: { kind: "tool_variant", id: `${toolName}:${variant.value}` },
        severity: "error",
        code: "unknown_document_identity",
        message: `Variant '${variant.value}' references unknown Document Identity '${docId}'.`,
        dependency: { kind: "document", id: docId },
        activationEffect: "held_back"
      });
    }
  }
}

function validateVariantTokenBudget(
  manifest: ToolManifest,
  variant: ToolManifestVariant,
  documentsById: Record<string, PublishedDocument>,
  diagnostics: ValidationDiagnostic[]
): void {
  const tokenBudget = variant.tokenBudget ?? manifest.tokenBudget;
  if (tokenBudget === undefined) {
    return;
  }

  const documents = variant.documentIds.map((docId) => documentsById[docId]);
  if (documents.some((document) => !document)) {
    return;
  }

  const tokenCount = documents.reduce((sum, document) => sum + document!.tokenCount, 0);
  if (tokenCount > tokenBudget) {
    diagnostics.push({
      subject: { kind: "tool_variant", id: `${manifest.name}:${variant.value}` },
      severity: "error",
      code: "token_budget_exceeded",
      message: `Variant '${variant.value}' resolves to ${tokenCount} tokens, exceeding the Token Budget of ${tokenBudget}.`,
      dependency: {
        kind: "token_budget",
        tokenBudget,
        tokenCount,
        documentIds: variant.documentIds
      },
      activationEffect: "held_back"
    });
  }
}


function isApprovedToolName(name: string): boolean {
  return APPROVED_STARTER_TOOL_NAMES.has(name) || /^get_[a-z0-9_]+_context$/.test(name);
}
