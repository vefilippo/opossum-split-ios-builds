/**
 * The receipt of a form that couldn't upload it: our own copy, handed to the outbox on Save. The
 * copy is deleted when the form no longer needs it, but never while an item in the outbox has it.
 */
import { create } from 'zustand';

import { type OutboxPhoto } from '@/lib/offline/types';

type ReceiptPhoto = {
  photo: OutboxPhoto | null;
  /** Deletes the copy it had before. Null when it is removed and when the form closes. */
  set: (photo: OutboxPhoto | null) => void;
  /**
   * Before saving: from now on the outbox deletes the copy, even if the form closes meanwhile.
   * Call the returned function when it didn't become an item: the form has it again.
   */
  handOver: () => () => void;
};

export const createReceiptPhoto = (deps: {
  deletePhoto: (uri: string) => Promise<void>;
  /** An item in the outbox has this copy. */
  isOwned: (uri: string) => boolean;
}) =>
  create<ReceiptPhoto>()((set, get) => {
    const handedOver = new Set<string>();

    const dispose = (photo: OutboxPhoto | null) => {
      if (photo && !handedOver.has(photo.uri) && !deps.isOwned(photo.uri)) {
        deps
          .deletePhoto(photo.uri)
          .catch((error: unknown) => console.warn('Could not delete a photo:', error));
      }
    };

    return {
      photo: null,
      set: (photo) => {
        const before = get().photo;
        set({ photo });
        if (before?.uri !== photo?.uri) {
          dispose(before);
        }
      },
      handOver: () => {
        const { photo } = get();
        if (photo) {
          handedOver.add(photo.uri);
        }
        return () => {
          if (!photo) {
            return;
          }
          handedOver.delete(photo.uri);
          // Replaced, removed or the form closed while it was being saved
          if (photo.uri !== get().photo?.uri) {
            dispose(photo);
          }
        };
      },
    };
  });
