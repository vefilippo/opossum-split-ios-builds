import { savedLanguageLoaded, useFollowPhoneLanguage } from '@/i18n';

import {
  BricolageGrotesque_600SemiBold,
  BricolageGrotesque_800ExtraBold,
} from '@expo-google-fonts/bricolage-grotesque';
import {
  Figtree_400Regular,
  Figtree_500Medium,
  Figtree_600SemiBold,
  Figtree_700Bold,
} from '@expo-google-fonts/figtree';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, SplashScreen, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { LogBox, StyleSheet, useColorScheme } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Toaster } from '@/components/ui';
import { clearStoredAnswers } from '@/lib/clearCaches';
import { ApiProvider } from '@/providers/ApiProvider';
import { useSaveLinkWhileSignedOut } from '@/providers/usePendingLink';
import { useSendWaiting } from '@/providers/useSendWaiting';
import { useAuthStore } from '@/store/authStore';
import { colors } from '@/theme/tokens';

void SplashScreen.preventAutoHideAsync();

// React Native's own dev warning when a native-driven animation (pull to refresh, the large title)
// ends with no JS listener. Nothing to fix in the app.
LogBox.ignoreLogs(['Sending `onAnimatedValueUpdate` with no listeners registered']);

/** Native headers, tab bars and back buttons take their colors from the semantic tokens. */
const navigationColors = {
  primary: colors.tint,
  background: colors.background,
  card: colors.background,
  text: colors.label,
  border: colors.separator,
};

/** Inside the providers, for the hooks that need them. */
const SendWaiting = () => {
  useSendWaiting();
  return null;
};

const RootLayout = () => {
  const scheme = useColorScheme();
  const status = useAuthStore((state) => state.status);
  const hydrate = useAuthStore((state) => state.hydrate);
  // The saved language is read from SecureStore, so English (or the phone's) doesn't flash first
  const [languageLoaded, setLanguageLoaded] = useState(false);
  const isReady = 'loading' !== status && languageLoaded;
  const baseTheme = 'dark' === scheme ? DarkTheme : DefaultTheme;
  const navigationTheme = { ...baseTheme, colors: { ...baseTheme.colors, ...navigationColors } };

  useSaveLinkWhileSignedOut();
  useFollowPhoneLanguage();

  useEffect(() => {
    // It signs nobody in when it fails
    hydrate().catch(console.warn);
  }, [hydrate]);

  useEffect(() => {
    // Phones updated from an older version still have them
    try {
      clearStoredAnswers();
    } catch (error) {
      console.warn(error);
    }
  }, []);

  useEffect(() => {
    void savedLanguageLoaded.finally(() => setLanguageLoaded(true));
  }, []);

  // The brand fonts (Android uses them; loading them everywhere keeps one code path)
  const [fontsLoaded, fontError] = useFonts({
    BricolageGrotesque_600SemiBold,
    BricolageGrotesque_800ExtraBold,
    Figtree_400Regular,
    Figtree_500Medium,
    Figtree_600SemiBold,
    Figtree_700Bold,
  });
  // A font that fails to load falls back to the system font rather than blocking the app
  const fontsReady = fontsLoaded || !!fontError;

  useEffect(() => {
    if (isReady && fontsReady) {
      void SplashScreen.hideAsync();
    }
  }, [isReady, fontsReady]);

  if (!isReady || !fontsReady) {
    return null;
  }

  const isSignedIn = 'signedIn' === status;

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <ThemeProvider value={navigationTheme}>
          <ApiProvider>
            <SendWaiting />
            <StatusBar style="auto" />
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: colors.background },
              }}
            >
              <Stack.Screen name="index" />
              <Stack.Protected guard={isSignedIn}>
                <Stack.Screen name="(app)" />
              </Stack.Protected>
              <Stack.Protected guard={!isSignedIn}>
                <Stack.Screen name="(auth)" />
              </Stack.Protected>
            </Stack>
            <Toaster />
          </ApiProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});

export default RootLayout;
