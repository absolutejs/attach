// Google Drive via the Google Picker. The customer signs in with Google in a
// popup and grants `drive.file` — access to the one file they pick, nothing
// else — then we download that file with the same short-lived token.
//
// Needs, in one Google Cloud project: the Picker API and Drive API enabled,
// an API key restricted to the site's referrers, and an OAuth web client
// whose "Authorized JavaScript origins" include the site.

import {
  AttachError,
  checkAttachment,
  downloadAttachment,
  loadScript,
  mimeFor,
  type AttachRules,
  type AttachSource,
} from "./index.js";

const GAPI_URL = "https://apis.google.com/js/api.js";
const GSI_URL = "https://accounts.google.com/gsi/client";
const DRIVE_FILE_SCOPE = "https://www.googleapis.com/auth/drive.file";
const DRIVE_FILES_URL = "https://www.googleapis.com/drive/v3/files";

type PickerDoc = { id: string; name: string; sizeBytes?: number | string };
type PickerResponse = { action: string; docs?: PickerDoc[] };

type PickerNamespace = {
  Action: { PICKED: string; CANCEL: string };
  ViewId: { DOCS_IMAGES: string; DOCS: string };
  DocsView: new (viewId: string) => {
    setMimeTypes: (types: string) => unknown;
    setIncludeFolders: (include: boolean) => unknown;
  };
  PickerBuilder: new () => PickerBuilder;
};

type PickerBuilder = {
  addView: (view: unknown) => PickerBuilder;
  setOAuthToken: (token: string) => PickerBuilder;
  setDeveloperKey: (key: string) => PickerBuilder;
  setAppId: (appId: string) => PickerBuilder;
  setCallback: (callback: (response: PickerResponse) => void) => PickerBuilder;
  setTitle: (title: string) => PickerBuilder;
  build: () => { setVisible: (visible: boolean) => void };
};

type TokenResponse = { access_token?: string; error?: string };

type GoogleGlobal = {
  picker?: PickerNamespace;
  accounts?: {
    oauth2: {
      initTokenClient: (config: {
        client_id: string;
        scope: string;
        callback: (response: TokenResponse) => void;
        error_callback?: (error: { type?: string }) => void;
      }) => { requestAccessToken: (options?: { prompt?: string }) => void };
    };
  };
};

type GapiGlobal = { load: (name: string, callback: () => void) => void };

const globals = () =>
  globalThis as { google?: GoogleGlobal; gapi?: GapiGlobal };

export type GoogleDriveSourceOptions = {
  /** Browser API key, restricted to the site's referrers and the Picker API. */
  apiKey: string;
  /** OAuth web client id from the same project. */
  clientId: string;
  /** Picker title shown above the file list. */
  title?: string;
};

/** The Cloud project number is the client id's leading digits. */
const projectNumber = (clientId: string) => clientId.split("-")[0] ?? "";

const loadPicker = async () => {
  await loadScript(GAPI_URL);
  const { gapi } = globals();
  if (!gapi)
    throw new AttachError("unavailable", "Google Drive couldn't load.");
  await new Promise<void>((resolve) => gapi.load("picker", resolve));
};

const requestToken = async (clientId: string) => {
  await loadScript(GSI_URL);
  const oauth = globals().google?.accounts?.oauth2;
  if (!oauth)
    throw new AttachError("unavailable", "Google sign-in couldn't load.");

  return new Promise<string>((resolve, reject) => {
    const client = oauth.initTokenClient({
      callback: (response) => {
        if (response.access_token) resolve(response.access_token);
        else
          reject(
            new AttachError("denied", "Google Drive access wasn't granted."),
          );
      },
      client_id: clientId,
      error_callback: (error) =>
        reject(
          error.type === "popup_closed"
            ? new AttachError("cancelled", "Google sign-in was closed.")
            : new AttachError("denied", "Google sign-in didn't finish."),
        ),
      scope: DRIVE_FILE_SCOPE,
    });
    client.requestAccessToken({ prompt: "" });
  });
};

const pickDoc = (
  picker: PickerNamespace,
  token: string,
  options: GoogleDriveSourceOptions,
  rules: AttachRules,
) =>
  new Promise<PickerDoc>((resolve, reject) => {
    const view = new picker.DocsView(picker.ViewId.DOCS);
    view.setMimeTypes(rules.extensions.map(mimeFor).join(","));
    view.setIncludeFolders(true);
    new picker.PickerBuilder()
      .addView(view)
      .setOAuthToken(token)
      .setDeveloperKey(options.apiKey)
      .setAppId(projectNumber(options.clientId))
      .setTitle(options.title ?? "Choose a file")
      .setCallback((response) => {
        if (response.action === picker.Action.PICKED) {
          const [doc] = response.docs ?? [];
          if (doc) resolve(doc);
          else reject(new AttachError("cancelled", "No file was chosen."));
        }
        if (response.action === picker.Action.CANCEL)
          reject(new AttachError("cancelled", "No file was chosen."));
      })
      .build()
      .setVisible(true);
  });

export const createGoogleDriveSource = (
  options: GoogleDriveSourceOptions,
): AttachSource => ({
  id: "google-drive",
  label: "Google Drive",
  prepare: async () => {
    await Promise.all([loadScript(GSI_URL), loadPicker()]);
  },
  pick: async (rules: AttachRules) => {
    // Load the picker first so the sign-in popup opens straight from the
    // click (browsers block popups that follow a slow await).
    const [token] = await Promise.all([
      requestToken(options.clientId),
      loadPicker(),
    ]);
    const picker = globals().google?.picker;
    if (!picker)
      throw new AttachError("unavailable", "Google Drive couldn't load.");
    const doc = await pickDoc(picker, token, options, rules);
    checkAttachment(
      { name: doc.name, size: Number(doc.sizeBytes ?? 0) },
      rules,
    );

    return downloadAttachment(
      `${DRIVE_FILES_URL}/${encodeURIComponent(doc.id)}?alt=media`,
      doc.name,
      { headers: { Authorization: `Bearer ${token}` } },
    );
  },
});
