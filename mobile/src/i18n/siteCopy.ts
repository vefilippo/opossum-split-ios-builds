/**
 * The website's sign-in copy (SITE_COPY.signin, [English, Italian] pairs) as i18next resources
 * under site.signin.*, so the app's sign-in and code screens say exactly what the website says.
 * Other languages fall back to English, as on the website.
 */
import { useTranslation } from 'react-i18next';

import { SITE_COPY } from '~/components/Site/siteCopy';

type Pairs = Record<string, readonly [string, string]>;
type Tree = { [key: string]: string | Tree };

/** The sign-in strings the app uses: plain text only (no inline HTML). */
export const SITE_SIGNIN_KEYS = [
  'lead',
  'google',
  'or',
  'email',
  'emailPh',
  'send',
  'sending',
  'sendHint',
  'sent.title',
  'sent.body',
  'sent.expiry',
  'code',
  'codeGo',
  'resend',
  'otherEmail',
  'noEmail',
  'err.email',
  'err.code',
  'err.codeLength',
  'invite.title',
  'invite.body',
  'invite.go',
] as const;

export type SiteSigninKey = (typeof SITE_SIGNIN_KEYS)[number];

const placeholders = (text: string) => text.replace(/\{(\w+)\}/g, '{{$1}}');

const setPath = (tree: Tree, dotted: string, value: string) => {
  const parts = dotted.split('.');
  let node = tree;
  for (const part of parts.slice(0, -1)) {
    node = (node[part] ??= {}) as Tree;
  }
  node[parts[parts.length - 1]!] = value;
};

/** `{x}` becomes `{{x}}`; dotted keys become nested ones. */
export const siteResources = (section: Pairs): { en: Tree; it: Tree } => {
  const en: Tree = {};
  const it: Tree = {};
  for (const [key, [english, italian]] of Object.entries(section)) {
    setPath(en, key, placeholders(english));
    setPath(it, key, placeholders(italian));
  }
  return { en, it };
};

const signin = siteResources(
  Object.fromEntries(
    SITE_SIGNIN_KEYS.map((key) => [key, (SITE_COPY.signin as unknown as Pairs)[key]!]),
  ),
);

/** The resources to merge into a language's catalog: English and Italian only. */
export const siteBundle = (code: string): Tree =>
  'en' === code || 'it' === code ? { site: { signin: signin[code] } } : {};

/** `t` for site.signin.* keys. */
export const useSiteText = () => {
  const { t } = useTranslation();
  return (key: SiteSigninKey, values?: Record<string, string>) =>
    String(t(`site.signin.${key}` as never, values as never));
};
