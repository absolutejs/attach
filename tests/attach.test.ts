import { describe, expect, test } from "bun:test";
import {
  AttachError,
  checkAttachment,
  isAttachCancel,
  mimeFor,
} from "../src/index.js";

const rules = { extensions: [".png", ".svg"], maxBytes: 1024 };

describe("checkAttachment", () => {
  test("accepts an allowed file under the limit", () => {
    expect(() => checkAttachment({ name: "Logo.PNG", size: 10 }, rules)).not.toThrow();
  });

  test("rejects other file types", () => {
    try {
      checkAttachment({ name: "logo.pdf", size: 10 }, rules);
      throw new Error("expected a rejection");
    } catch (error) {
      expect(error).toBeInstanceOf(AttachError);
      expect((error as AttachError).reason).toBe("type");
    }
  });

  test("rejects files over the limit", () => {
    expect(() => checkAttachment({ name: "a.svg", size: 2048 }, rules)).toThrow(
      /over the/,
    );
  });
});

test("cancel is not an error to show", () => {
  expect(isAttachCancel(new AttachError("cancelled", "x"))).toBe(true);
  expect(isAttachCancel(new AttachError("denied", "x"))).toBe(false);
  expect(isAttachCancel(new Error("x"))).toBe(false);
});

test("mimeFor maps common artwork types", () => {
  expect(mimeFor("art.SVG")).toBe("image/svg+xml");
  expect(mimeFor("photo.jpeg")).toBe("image/jpeg");
  expect(mimeFor("unknown.xyz")).toBe("application/octet-stream");
});
