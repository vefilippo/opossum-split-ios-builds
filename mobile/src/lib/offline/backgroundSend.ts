/**
 * Sends waiting expenses with the app closed. Android picks the moment (at least 15 minutes apart,
 * only with a connection), so it is best effort: the app also sends while it is open.
 */
import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';

import { backgroundRunResult, createQueue } from './backgroundRun';

/** Android remembers the task by this name: renaming it drops what was registered. */
const TASK = 'opossum-offline-send';

/** Call while the app's entry loads: Android may start the app just for this, with no screens. */
export const defineBackgroundSend = (run: () => Promise<void>): void => {
  TaskManager.defineTask(TASK, () => backgroundRunResult(run, BackgroundTask.BackgroundTaskResult));
};

// An unregister must not overtake a register still under way, or the task would stay
const inTurn = createQueue();

// Without it, items are sent when the app is next opened
export const registerBackgroundSend = (): Promise<void> =>
  inTurn(() => BackgroundTask.registerTaskAsync(TASK, { minimumInterval: 15 }));

// A run that still happens finds nothing to send
export const unregisterBackgroundSend = (): Promise<void> =>
  inTurn(() => BackgroundTask.unregisterTaskAsync(TASK));
