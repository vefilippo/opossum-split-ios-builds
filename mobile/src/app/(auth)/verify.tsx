import { router, useLocalSearchParams } from 'expo-router';
import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import * as Clipboard from 'expo-clipboard';
import { Platform, StyleSheet, View } from 'react-native';

import { confirmEraseOthers } from '@/components/auth/confirmErase';
import { Button, Chip, CodeInput, Icon, Screen, Text, icons, toast } from '@/components/ui';
import { useSiteText } from '@/i18n/siteCopy';
import { AuthApiError, sendEmailCode, verifyEmailCode } from '@/lib/authApi';
import { formatDuration, useSecondsLeft } from '@/lib/countdown';
import { codeErrorKind } from '@/lib/codeError';
import { codeFromClipboard } from '@/lib/pasteCode';
import { EMAIL_CODE_CHARACTER, EMAIL_CODE_LENGTH } from '@/lib/socialAuth';
import { useAuthStore } from '@/store/authStore';
import { colors, spacing } from '@/theme/tokens';

const lockedUntil = (error: unknown) =>
  error instanceof AuthApiError && 429 === error.status && error.retryAfterSeconds
    ? Date.now() + error.retryAfterSeconds * 1000
    : null;

const Verify = () => {
  const { t } = useTranslation();
  const { email = '' } = useLocalSearchParams<{ email?: string }>();
  const signIn = useAuthStore((state) => state.signIn);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  // Set from Retry-After when the server rate limits code checks or resends
  const [verifyLockedUntil, setVerifyLockedUntil] = useState<number | null>(null);
  const [resendLockedUntil, setResendLockedUntil] = useState<number | null>(null);
  const verifySecondsLeft = useSecondsLeft(verifyLockedUntil);
  const resendSecondsLeft = useSecondsLeft(resendLockedUntil);
  const isLocked = 0 < verifySecondsLeft;
  const wasLocked = null !== verifyLockedUntil && !isLocked;

  // State is stale inside a render's callbacks, so auto-submit plus a Verify tap could both run
  const inFlight = useRef(false);

  const verify = async (value: string) => {
    if (inFlight.current || isLocked) {
      return;
    }

    if (EMAIL_CODE_LENGTH !== value.length) {
      setError(String(t('site.signin.err.codeLength' as never)));
      return;
    }

    setError(null);
    setVerifyLockedUntil(null);
    inFlight.current = true;
    setVerifying(true);

    try {
      // Signing in flips the protected routes, which replaces this screen with the app.
      const result = await verifyEmailCode(email, value);
      if (!(await signIn(result, confirmEraseOthers(t)))) {
        // The code is used up: back to where the email is typed
        setCode('');
        router.back();
      }
    } catch (verifyError) {
      const until = lockedUntil(verifyError);

      if (until) {
        // Too many guesses burn the code, so start over once the lockout ends
        setCode('');
        setVerifyLockedUntil(until);
      } else {
        setError(
          verifyError instanceof AuthApiError
            ? // The website's wrong-code line (B1 shot signin-badcode), only for a
              // real rejection; no connection or a server error keeps its own message
              'wrong_code' === codeErrorKind(verifyError.status)
              ? String(t('site.signin.err.code' as never))
              : verifyError.message
            : t('common.something_went_wrong'),
        );
      }
    } finally {
      // Harmless after a successful sign-in has replaced this screen
      inFlight.current = false;
      setVerifying(false);
    }
  };

  const resend = async () => {
    setResending(true);

    try {
      await sendEmailCode(email);
      setCode('');
      setError(null);
      setVerifyLockedUntil(null);
      toast.success(t('auth.code_resent'));
    } catch (resendError) {
      const until = lockedUntil(resendError);

      if (until) {
        setResendLockedUntil(until);
      }
      toast.error(
        resendError instanceof AuthApiError
          ? resendError.message
          : t('common.something_went_wrong'),
      );
    } finally {
      setResending(false);
    }
  };

  const site = useSiteText();
  const isAndroid = 'android' === Platform.OS;

  // "Incolla il codice": fills the boxes only with a clean code (pasteCode.ts)
  const paste = async () => {
    const pasted = codeFromClipboard(
      await Clipboard.getStringAsync(),
      EMAIL_CODE_LENGTH,
      EMAIL_CODE_CHARACTER,
    );
    if (pasted) {
      setCode(pasted);
      setError(null);
      void verify(pasted);
    }
  };

  const status = isLocked
    ? t('auth.too_many_attempts', { time: formatDuration(verifySecondsLeft) })
    : wasLocked
      ? t('auth.try_again_now')
      : error;

  // B1 call 18 (shots signin-code, signin-badcode) and E1's, in the website's sign-in words
  return (
    <Screen keyboard scroll edges={['bottom']}>
      <View style={styles.droid}>
        <Text variant="largeTitle" weight="bold" accessibilityRole="header">
          {site('sent.title')}
        </Text>
        <Text variant="callout">{site('sent.body', { email })}</Text>
        <Text variant="footnote" color="secondaryLabel">
          {site('sent.expiry')}
        </Text>
        <Text variant="subheadline" weight="semibold" style={styles.droidLabel}>
          {site('code')}
        </Text>
        <View
          style={isLocked ? styles.locked : null}
          pointerEvents={isLocked ? 'none' : 'auto'}
          accessibilityState={{ disabled: isLocked }}
        >
          <CodeInput
            value={code}
            onChange={(value) => {
              setCode(value);
              setError(null);
            }}
            length={EMAIL_CODE_LENGTH}
            allowed={EMAIL_CODE_CHARACTER}
            onComplete={verify}
            autoFocus
            error={!!error || isLocked}
          />
        </View>
        {/* iPhone's keyboard offers the code itself */}
        {isAndroid ? (
          <View style={styles.pasteRow}>
            <Chip
              label={t('droid.paste_code')}
              leading={<Icon name={icons.clipboard} size={16} color={colors.label} />}
              selected={false}
              check={false}
              disabled={isLocked}
              onPress={() => void paste()}
            />
          </View>
        ) : null}
        {status ? (
          <View style={styles.droidStatus} accessibilityLiveRegion="polite">
            {isLocked || error ? (
              <Icon name={icons.error} size={18} color={colors.negative} />
            ) : null}
            <Text
              variant="footnote"
              color={isLocked || error ? 'negative' : 'secondaryLabel'}
              style={styles.flex}
            >
              {status}
            </Text>
          </View>
        ) : null}
        <View style={styles.actions}>
          <Button
            size="large"
            fullWidth
            title={verifying ? t('auth.verifying') : site('codeGo')}
            loading={verifying}
            disabled={isLocked}
            onPress={() => verify(code)}
          />
          <Button
            variant="plain"
            title={
              0 < resendSecondsLeft
                ? t('auth.resend_code_in', { time: formatDuration(resendSecondsLeft) })
                : site('resend')
            }
            loading={resending}
            disabled={0 < resendSecondsLeft}
            onPress={resend}
          />
          <Button variant="plain" title={site('otherEmail')} onPress={() => router.back()} />
        </View>
        <Text variant="footnote" color="secondaryLabel" align="center">
          {site('noEmail')}
        </Text>
      </View>
    </Screen>
  );
};

const styles = StyleSheet.create({
  droid: { gap: spacing[3], paddingTop: spacing[2], paddingBottom: spacing[6] },
  droidLabel: { marginTop: spacing[3] },
  pasteRow: { flexDirection: 'row' },
  droidStatus: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  flex: { flex: 1 },
  locked: {
    opacity: 0.5,
  },
  actions: {
    gap: spacing[2],
  },
});

export default Verify;
