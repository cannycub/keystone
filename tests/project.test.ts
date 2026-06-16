import { describe, expect, it } from "vitest";

import { getProjectDescriptor } from "../src/index.js";

describe("Company Context MCP project skeleton", () => {
  it("exposes the project descriptor through the public TypeScript entrypoint", () => {
    expect(getProjectDescriptor()).toEqual({
      name: "Company Context MCP",
      runtime: "TypeScript on Node.js",
      testRunner: "Vitest"
    });
  });
});
