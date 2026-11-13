// Dropbox Chooser: the customer picks one file from their Dropbox; we fetch
// it through the direct link the Chooser returns. Needs only the app's public
// key, and the site's domain added under "Chooser, Saver, and Embedder".

import {
  AttachError,
  checkAttachment,
  downloadAttachment,
  loadScript,
  type AttachRules,
  type AttachSource,
} from "./index.js";

const DROPINS_URL = "https://www.dropbox.com/static/api/2/dropins.js";

type ChooserFile = { link: string; name: string; bytes: number };

type DropboxGlobal = {
  choose: (options: {
    success: (files: ChooserFile[]) => void;
    cancel: () => void;
    linkType: "direct";
    multiselect: false;
    extensions: string[];
    sizeLimit?: number;
    folderselect: false;
  }) => void;
  isBrowserSupported: () => boolean;
};

const dropboxGlobal = () =>
  (globalThis as { Dropbox?: DropboxGlobal }).Dropbox;

export type DropboxSourceOptions = {
  /** The Dropbox app key (public; it ships in the page either way). */
  appKey: string;
};

export const createDropboxSource = ({
  appKey,
}: DropboxSourceOptions): AttachSource => ({
  id: "dropbox",
  label: "Dropbox",
  prepare: () =>
    loadScript(DROPINS_URL, { "data-app-key": appKey, id: "dropboxjs" }),
  pick: async (rules: AttachRules) => {
    await loadScript(DROPINS_URL, { "data-app-key": appKey, id: "dropboxjs" });
    const dropbox = dropboxGlobal();
    if (!dropbox?.isBrowserSupported())
      throw new AttachError(
        "unavailable",
        "Dropbox isn't available in this browser.",
      );
    const chosen = await new Promise<ChooserFile>((resolve, reject) => {
      dropbox.choose({
        cancel: () =>
          reject(new AttachError("cancelled", "No file was chosen.")),
        extensions: rules.extensions,
        folderselect: false,
        linkType: "direct",
        multiselect: false,
        ...(rules.maxBytes ? { sizeLimit: rules.maxBytes } : {}),
        success: (files) => {
          const [file] = files;
          if (file) resolve(file);
          else reject(new AttachError("cancelled", "No file was chosen."));
        },
      });
    });
    checkAttachment({ name: chosen.name, size: chosen.bytes }, rules);

    return downloadAttachment(chosen.link, chosen.name);
  },
});
