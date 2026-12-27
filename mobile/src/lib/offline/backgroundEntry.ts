/**
 * Loaded first by the app's entry (index.ts), so Android finds the task also when it starts the
 * app without a screen: Expo Router only loads src/app when it draws. Nothing here may pull in
 * screens: what sending needs is loaded when it runs. The import below only needs
 * expo-task-manager, which every build of the app has; defining the task is what may fail.
 */
import { defineBackgroundSend } from './backgroundSend';

try {
  defineBackgroundSend(async () => {
    const { sendInBackground } = await import('./sendInBackground');
    await sendInBackground();
  });
} catch (error) {
  // Without it, items are sent when the app is next opened
  console.warn('Could not define the background task:', error);
}
