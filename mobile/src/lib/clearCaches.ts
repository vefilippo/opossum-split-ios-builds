/**
 * The copies of a person's photos and exports in the app's cache. The outbox's own photos are in
 * the offline folder (offline/files.ts), and stay.
 */
import { Directory, File, Paths } from 'expo-file-system';
import { Image } from 'expo-image';

import { isExportFile } from '@/components/account/exportFile';

import { NETWORK_CACHE_FOLDER, isStoredAnswer } from './networkCache';

/** Where expo-image-picker leaves its copy of each picked photo. */
const PICKER_FOLDER = 'ImagePicker';

export const clearPickedPhotos = () => {
  const folder = new Directory(Paths.cache, PICKER_FOLDER);
  if (folder.exists) {
    folder.delete();
  }
};

/** "Download my data" and the CSV files, left there for the app they were shared with. */
export const clearExports = () =>
  Paths.cache.list().forEach((entry) => {
    if (entry instanceof File && isExportFile(entry.name)) {
      entry.delete();
    }
  });

/** The server's answers that versions before 1.1.0 left in the network cache. */
export const clearStoredAnswers = () => {
  const folder = new Directory(Paths.cache, NETWORK_CACHE_FOLDER);
  if (!folder.exists) {
    return;
  }
  folder.list().forEach((entry) => {
    if (!(entry instanceof File && isStoredAnswer(entry.name))) {
      return;
    }
    try {
      entry.delete();
    } catch (error) {
      // The open cache may have dropped it meanwhile: the others still have to go
      console.warn(error);
    }
  });
};

/** Receipts and profile photos. Android only does it with the app open. */
export const clearImages = async () => {
  await Image.clearMemoryCache();
  if (!(await Image.clearDiskCache())) {
    console.warn('The image cache was not cleared');
  }
};
