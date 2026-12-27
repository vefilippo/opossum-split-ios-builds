/**
 * Replaces a file so that after a crash it holds the old text or the new one, never half: the new
 * text is written beside it (`next`), then takes its place. Kept free of Expo so tests pin it.
 */
export const replaceFile = async (
  files: {
    hasTarget: () => boolean;
    hasNext: () => boolean;
    writeNext: (text: string) => Promise<void>;
    moveNext: () => Promise<void>;
    removeNext: () => void;
  },
  text: string,
) => {
  if (!files.hasTarget() && files.hasNext()) {
    // The app stopped just before the last step: this is the only copy, so it isn't written over
    await files.moveNext();
  }
  const hadTarget = files.hasTarget();
  try {
    await files.writeNext(text);
    await files.moveNext();
  } catch (error) {
    // Left there, a first text would be read at the next start though its write failed
    if (!hadTarget || files.hasTarget()) {
      try {
        files.removeNext();
      } catch (removeError) {
        console.warn('Could not remove a half-written file:', removeError);
      }
    }
    throw error;
  }
};
