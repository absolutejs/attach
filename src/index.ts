// @absolutejs/attach — let a customer attach a file from wherever it lives:
// their device, Google Drive or Dropbox. Every source resolves to a plain
// browser `File`, so the app's existing upload path handles all of them the
// same way. Provider pickers live in `@absolutejs/attach/google-drive` and
// `@absolutejs/attach/dropbox` and load their official scripts on demand.

export type AttachSourceId = "device" | "google-drive" | "dropbox";

export type AttachRules = {
  /** Allowed extensions, lower case with the dot: [".png", ".svg"]. */
  extensions: string[];
  /** Largest accepted file in bytes. */
  maxBytes?: number;
};

export type AttachSource = {
  id: AttachSourceId;
  /** Button text: "Google Drive", "Dropbox". */
  label: string;
  /** Opens the provider's picker; resolves with the chosen file. */
  pick: (rules: AttachRules) => Promise<File>;
  /** Preloads the provider's scripts (call when the upload UI opens) so the
   *  picker or sign-in popup opens straight from the click. */
  prepare?: () => Promise<void>;
};

export type AttachFailure =
  | "cancelled"
  | "type"
  | "too-large"
  | "denied"
  | "unavailable"
  | "download";

export class AttachError extends Error {
  readonly reason: AttachFailure;
  /** The provider's HTTP status, when a download was refused. */
  readonly status?: number;

  constructor(
    reason: AttachFailure,
    message: string,
    options?: ErrorOptions & { status?: number },
  ) {
    super(message, options);
    this.name = "AttachError";
    this.reason = reason;
    if (options?.status !== undefined) this.status = options.status;
  }
}

/** A cancelled picker is a normal outcome, not something to show as an error. */
export const isAttachCancel = (error: unknown) =>
  error instanceof AttachError && error.reason === "cancelled";

const extensionOf = (name: string) => {
  const dot = name.lastIndexOf(".");

  return dot === -1 ? "" : name.slice(dot).toLowerCase();
};

const MEGABYTE = 1024 * 1024;

/** Throws an AttachError when the file breaks the rules. */
export const checkAttachment = (
  file: { name: string; size: number },
  rules: AttachRules,
) => {
  const extension = extensionOf(file.name);
  if (!rules.extensions.includes(extension))
    throw new AttachError(
      "type",
      `${file.name} isn't a supported file — use ${rules.extensions.join(", ")}.`,
    );
  if (rules.maxBytes !== undefined && file.size > rules.maxBytes)
    throw new AttachError(
      "too-large",
      `${file.name} is over the ${Math.round(rules.maxBytes / MEGABYTE)} MB limit.`,
    );
};

const MIME_BY_EXTENSION: Record<string, string> = {
  ".gif": "image/gif",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
};

/** Best-effort MIME type for an extension (providers don't always send one). */
export const mimeFor = (name: string) =>
  MIME_BY_EXTENSION[extensionOf(name)] ?? "application/octet-stream";

/** Downloads a provider file into a `File`, keeping its name. */
export const downloadAttachment = async (
  url: string,
  name: string,
  init?: RequestInit,
) => {
  // An abort of the caller's own signal is a cancel, not a failed download.
  const failed = (error: unknown) =>
    init?.signal?.aborted
      ? new AttachError("cancelled", `Downloading ${name} was cancelled.`, { cause: error })
      : new AttachError("download", `Couldn't download ${name}.`, { cause: error });
  let response: Response;
  try {
    response = await fetch(url, init);
  } catch (error) {
    throw failed(error);
  }
  if (!response.ok)
    throw new AttachError(
      response.status === 401 || response.status === 403 ? "denied" : "download",
      `Couldn't download ${name} (${response.status}).`,
      { status: response.status },
    );
  // The body can still fail after the headers arrive (a dropped connection).
  let blob: Blob;
  try {
    blob = await response.blob();
  } catch (error) {
    throw failed(error);
  }

  return new File([blob], name, {
    type: blob.type && blob.type !== "application/octet-stream"
      ? blob.type
      : mimeFor(name),
  });
};

const scripts = new Map<string, Promise<void>>();

/** Loads a provider script once per page; later calls reuse it. */
export const loadScript = (
  src: string,
  attributes: Record<string, string> = {},
) => {
  const existing = scripts.get(src);
  if (existing) return existing;
  const loading = new Promise<void>((resolve, reject) => {
    if (typeof document === "undefined") {
      reject(new AttachError("unavailable", "Pickers only run in a browser."));

      return;
    }
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    for (const [key, value] of Object.entries(attributes))
      script.setAttribute(key, value);
    script.onload = () => resolve();
    script.onerror = () => {
      scripts.delete(src);
      reject(new AttachError("unavailable", `Couldn't load ${src}.`));
    };
    document.head.appendChild(script);
  });
  scripts.set(src, loading);

  return loading;
};
