import { describe, it, expect } from "vitest";

import { parseValidationYAML } from "./validationfileformat";

describe("parsing validation YAML", () => {
  it("returns properly for missing relationships", () => {
    expect(
      parseValidationYAML(`schema: hi
`),
    ).toEqual({ schema: "hi" });
  });

  it("returns properly for relationships without a value", () => {
    expect(
      parseValidationYAML(`schema: hi
relationships:
`),
    ).toEqual({ schema: "hi", relationships: null });
  });

  it("returns an error for relationships that are not a string", () => {
    expect(
      parseValidationYAML(`schema: hi
relationships:
  - hello
`),
    ).toHaveProperty("message");
  });

  it("returns an error for a missing schema", () => {
    expect(
      parseValidationYAML(`relationships: hello
`),
    ).toHaveProperty("message");
  });

  it("returns properly for missing assertions", () => {
    expect(
      parseValidationYAML(`schema: hi
relationships: hello
`),
    ).toHaveProperty("schema");
  });

  it("returns properly for missing validation", () => {
    expect(
      parseValidationYAML(`schema: hi
relationships: hello
assertions: {}
`),
    ).toHaveProperty("schema");
  });

  it("returns properly for fully valid", () => {
    const parsed = parseValidationYAML(`schema: hi
relationships: hello
assertions: {}
validation: {}
    `);
    expect(parsed).toHaveProperty("schema");
  });

  it("returns properly with checkWatches populated", () => {
    const parsed = parseValidationYAML(`schema: hi
relationships: hello
checkWatches:
  - object: document:firstdoc
    action: view
    subject: user:tom
    context: ""
`);
    expect(parsed).toEqual({
      schema: "hi",
      relationships: "hello",
      checkWatches: [
        {
          object: "document:firstdoc",
          action: "view",
          subject: "user:tom",
          context: "",
        },
      ],
    });
  });

  it("returns properly without checkWatches (undefined)", () => {
    const parsed = parseValidationYAML(`schema: hi
relationships: hello
`);
    expect(parsed).toHaveProperty("schema");
    expect((parsed as { checkWatches?: unknown }).checkWatches).toBeUndefined();
  });
});
