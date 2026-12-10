import { describe, expect, test } from "bun:test";
import { Type } from "typebox";
import { Value } from "typebox/value";
import { manifest } from "../src/manifest.js";

describe("manifest schemas", () => {
  test("settings are a typebox 1.x object schema", () => {
    expect(Type.IsObject(manifest.settings)).toBe(true);
    expect(Value.Default(manifest.settings, {})).toEqual({});
  });

  test("every tool input is a typebox 1.x schema", () => {
    for (const tool of manifest.tools ?? []) {
      expect({
        tool: tool.name,
        typebox: Type.IsObject(tool.input) || Type.IsUnion(tool.input),
      }).toEqual({ tool: tool.name, typebox: true });
    }
  });
});
