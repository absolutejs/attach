import { defineManifest } from "@absolutejs/manifest";
import { Type } from "@sinclair/typebox";
export const manifest = defineManifest<Record<string, never>>()({
  contract: 2,
  identity: {
    name: "@absolutejs/attach",
    description:
      "Let customers attach a file from their device, Google Drive or Dropbox — every source resolves to a plain browser File.",
    tagline: "Attach a file from wherever it lives.",
    category: "content",
    accent: "#0ea5e9",
    docsUrl: "https://github.com/absolutejs/attach",
  },
  discovery: {
    audiences: ["app-developers"],
    intents: [
      "let a customer upload a file from Google Drive",
      "let a customer upload a file from Dropbox",
      "attach artwork or a logo from cloud storage",
    ],
    keywords: ["upload", "file picker", "google drive", "dropbox", "attach"],
  },
  settings: Type.Object({}, { additionalProperties: false }),
  wiring: [],
});
