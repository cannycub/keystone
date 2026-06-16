export interface ProjectDescriptor {
  name: "Company Context MCP";
  runtime: "TypeScript on Node.js";
  testRunner: "Vitest";
}

export function getProjectDescriptor(): ProjectDescriptor {
  return {
    name: "Company Context MCP",
    runtime: "TypeScript on Node.js",
    testRunner: "Vitest"
  };
}
