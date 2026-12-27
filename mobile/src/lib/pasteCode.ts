/**
 * "Incolla il codice / Paste code" on the code screen (B1 call 18): the clipboard fills the boxes
 * only when it holds exactly a code, trimmed (and, given the code alphabet, only its characters);
 * any other text is left alone.
 */
export const codeFromClipboard = (text: string, length = 6, allowed?: RegExp): string | null => {
  const code = text.trim().toUpperCase();
  if (!new RegExp(`^[A-Z0-9]{${length}}$`).test(code)) {
    return null;
  }
  return !allowed || [...code].every((character) => allowed.test(character)) ? code : null;
};
