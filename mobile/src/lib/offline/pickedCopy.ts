/** Whether this is the image picker's own copy, in its folder in the cache (expo-image-picker). */
export const isPickersCopy = (uri: string, cacheUri: string) => {
  const folder = `${cacheUri.replace(/\/$/, '')}/ImagePicker/`;
  const name = uri.startsWith(folder) ? uri.slice(folder.length) : '';
  return '' !== name && !name.includes('/');
};
