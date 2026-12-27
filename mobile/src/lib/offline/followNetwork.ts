import { type NetworkReading, hasNoConnection, isOffline } from './network';

type Listen<T> = (listener: (value: T) => void) => () => void;

/**
 * Tells React Query whether there is a connection (`onlineManager.setEventListener`), and the
 * screens whether to say they are offline. Also reads the state again when the app comes to the
 * front, as changes can be missed while it is asleep.
 */
export const followNetwork =
  (phone: {
    read: () => Promise<NetworkReading>;
    onChange: Listen<NetworkReading>;
    onForeground: Listen<void>;
    setOffline: (offline: boolean) => void;
  }) =>
  (setOnline: (online?: boolean) => void) => {
    let latest = 0;
    let onlyUnchecked = false;
    const apply = (state: NetworkReading) => {
      latest++;
      const noConnection = hasNoConnection(state);
      const offline = isOffline(state);
      phone.setOffline(offline);
      setOnline(!noConnection);
      if (onlyUnchecked && !offline) {
        // The internet is back on the same network. Without a value it means "online again":
        // React Query saw no change, and what failed meanwhile has to be asked for again
        setOnline();
      }
      onlyUnchecked = offline && !noConnection;
    };
    const read = () => {
      const turn = ++latest;
      phone
        .read()
        // A change that arrived while reading is newer
        .then((state) => (turn === latest ? apply(state) : undefined))
        .catch(console.warn);
    };

    const stops = [phone.onChange(apply), phone.onForeground(read)];
    read();
    return () => {
      latest++;
      stops.forEach((stop) => stop());
    };
  };
