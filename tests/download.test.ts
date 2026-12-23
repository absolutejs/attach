import { afterEach, expect, test } from "bun:test";
import { AttachError, downloadAttachment } from "../src/index.js";

const realFetch = globalThis.fetch;
const answer = (respond: (init?: RequestInit) => Promise<Response>) => {
  globalThis.fetch = (async (_url: unknown, init?: RequestInit) => respond(init)) as typeof fetch;
};
afterEach(() => {
  globalThis.fetch = realFetch;
});

test("a refused download carries its status", async () => {
  answer(async () => new Response("", { status: 403 }));
  await expect(downloadAttachment("https://files.test/a", "a.pdf")).rejects.toMatchObject({
    reason: "denied",
    status: 403,
  });
});

test("a connection that drops mid-body is a download failure with its cause", async () => {
  answer(async () => {
    const body = new ReadableStream({
      pull: (controller) => controller.error(new TypeError("connection reset")),
    });
    return new Response(body);
  });
  const error = await downloadAttachment("https://files.test/a", "a.pdf").then(
    () => undefined,
    (thrown: unknown) => thrown,
  );
  expect(error).toBeInstanceOf(AttachError);
  expect(error).toMatchObject({ reason: "download" });
  expect((error as Error).cause).toBeInstanceOf(TypeError);
});

test("the caller's own abort is a cancel", async () => {
  const controller = new AbortController();
  answer(async (init) => {
    controller.abort();
    throw init?.signal?.reason;
  });
  await expect(
    downloadAttachment("https://files.test/a", "a.pdf", { signal: controller.signal }),
  ).rejects.toMatchObject({ reason: "cancelled" });
});
