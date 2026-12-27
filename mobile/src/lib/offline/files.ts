/**
 * The offline files, in the app's private storage (Android never backs them up: see
 * plugins/offlineBackup.test.ts). Everything lives in one folder, so signing out can erase it whole.
 */
import { Directory, File, Paths } from 'expo-file-system';

import { isPickersCopy } from './pickedCopy';
import { replaceFile } from './replaceFile';
import { type OutboxPhoto } from './types';

/** The storage the outbox and the saved data are given, so their tests can use a fake. */
export type TextFiles = {
  /** Null when there is no such file, or it is larger than `maxBytes`. */
  readText: (name: string, maxBytes?: number) => Promise<string | null>;
  /** Replaces the whole file: after a crash it holds the old text or the new one, never half. */
  writeText: (name: string, text: string) => Promise<void>;
  remove: (name: string) => Promise<void>;
};

const folder = () => new Directory(Paths.document, 'offline');
const photosFolder = () => new Directory(folder(), 'photos');

const ensure = (directory: Directory) => {
  if (!directory.exists) {
    directory.create({ intermediates: true, idempotent: true });
  }
  return directory;
};

const removeFile = (file: File) => {
  if (file.exists) {
    file.delete();
  }
};

export const textFiles: TextFiles = {
  readText: async (name, maxBytes = Infinity) => {
    let file = new File(folder(), name);
    if (!file.exists) {
      // The app stopped while the new file was taking the old one's place: the new one is complete
      file = new File(folder(), `${name}.new`);
    }
    return file.exists && file.size <= maxBytes ? file.text() : null;
  },
  writeText: async (name, text) => {
    const parent = ensure(folder());
    // Made anew each time: a moved `File` points to where it went
    const target = () => new File(parent, name);
    const next = () => new File(parent, `${name}.new`);
    await replaceFile(
      {
        hasTarget: () => target().exists,
        hasNext: () => next().exists,
        writeNext: async (content) => {
          const file = next();
          file.create({ overwrite: true });
          await file.write(content);
        },
        moveNext: () => next().move(target(), { overwrite: true }),
        removeNext: () => removeFile(next()),
      },
      text,
    );
  },
  remove: async (name) => {
    removeFile(new File(folder(), name));
    removeFile(new File(folder(), `${name}.new`));
  },
};

/** Copies a picked photo into our folder: the picker's own copy can be cleaned up by Android. */
export const keepPhoto = async (
  photo: Pick<OutboxPhoto, 'uri' | 'name' | 'type'>,
  id: string,
): Promise<OutboxPhoto> => {
  const source = new File(photo.uri);
  const copy = new File(ensure(photosFolder()), `${id}${source.extension}`);
  await source.copy(copy, { overwrite: true });
  return { uri: copy.uri, name: photo.name, type: photo.type, size: copy.size ?? 0 };
};

/** Once we have our own copy. Anything that isn't the picker's, e.g. in the gallery, stays. */
export const deletePickedCopy = async (uri: string) => {
  if (isPickersCopy(uri, Paths.cache.uri)) {
    removeFile(new File(uri));
  }
};

export const deletePhoto = async (uri: string) => removeFile(new File(uri));

/** Deletes the photos no item uses any more, e.g. after the app was stopped mid-way. */
export const deleteStrayPhotos = async (usedUris: string[]) => {
  const directory = photosFolder();
  if (!directory.exists) {
    return;
  }
  const used = new Set(usedUris.map((uri) => uri.split('/').pop()));
  directory.list().forEach((entry) => {
    if (entry instanceof File && !used.has(entry.name)) {
      entry.delete();
    }
  });
};

/** Saved data, outbox and photos: when the person signs out or deletes the account. */
export const eraseOfflineFiles = async () => {
  const directory = folder();
  if (directory.exists) {
    directory.delete();
  }
};
