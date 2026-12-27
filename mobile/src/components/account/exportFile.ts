/** "Download my data" saves this file, the website's name for it (src/pages/account.tsx). */
export const DATA_EXPORT_FILE_NAME = 'opossum-split-data.json';

/** Whether a file in the app's cache is an export: that one, or a group's or friend's CSV. */
export const isExportFile = (name: string) =>
  DATA_EXPORT_FILE_NAME === name || name.endsWith('.csv');
