# @absolutejs/attach

Let a customer attach a file from wherever it lives — their device, Google
Drive or Dropbox. Every source resolves to a plain browser `File`, so your
existing upload path (UploadThing, S3, `@absolutejs/blob`) handles all of them
the same way.

```ts
import { isAttachCancel, type AttachRules } from "@absolutejs/attach";
import { createDropboxSource } from "@absolutejs/attach/dropbox";
import { createGoogleDriveSource } from "@absolutejs/attach/google-drive";

const rules: AttachRules = { extensions: [".png", ".jpg", ".svg"], maxBytes: 32 * 1024 * 1024 };
const sources = [
  createGoogleDriveSource({ apiKey, clientId }),
  createDropboxSource({ appKey }),
];

// When the upload UI opens, so the popup opens straight from the click:
sources.forEach((source) => void source.prepare?.());

try {
  const file = await sources[0].pick(rules);
  await upload(file);
} catch (error) {
  if (!isAttachCancel(error)) showError(error);
}
```

Failures are `AttachError` with a `reason`: `cancelled`, `type`, `too-large`,
`denied`, `unavailable` or `download`.

## Provider setup

**Dropbox** — create an app at dropbox.com/developers (App folder access is
enough; the Chooser doesn't use scopes) and add your site's domain under
"Chooser, Saver, and Embedder". Pass the app key.

**Google Drive** — in one Google Cloud project: enable the Google Picker API
and Google Drive API, create a browser API key restricted to your site's
referrers and the Picker API, and add your site to the OAuth web client's
"Authorized JavaScript origins". Pass the API key and client id. Customers
grant `drive.file`: access to the single file they pick.

## License

Business Source License 1.1 — see [LICENSE](./LICENSE). Changes to Apache 2.0
on November 13, 2030.
