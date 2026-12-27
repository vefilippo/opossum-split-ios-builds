import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';

/**
 * Android, edge to edge: the window doesn't resize for the keyboard, so lists and sheets add its
 * height themselves (the search results in a group, settle up's Record button). 0 on iOS, which
 * insets scroll views on its own.
 */
export const useKeyboardInset = (): number => {
  const [inset, setInset] = useState(0);

  useEffect(() => {
    if ('android' !== Platform.OS) {
      return;
    }
    const show = Keyboard.addListener('keyboardDidShow', (event) =>
      setInset(event.endCoordinates.height),
    );
    const hide = Keyboard.addListener('keyboardDidHide', () => setInset(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  return inset;
};
