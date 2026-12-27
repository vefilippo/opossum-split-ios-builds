import { getDeviceLocale } from '@/i18n';

/** A date in the device's medium style ("21 Oct 2026", "Oct 21, 2026"), like the date picker. */
export const formatDate = (date: Date) =>
  new Intl.DateTimeFormat(getDeviceLocale(), { dateStyle: 'medium' }).format(date);

/** "11 dic", "Dec 11": the website's short date (src/components/App/ExpenseRow.tsx). */
export const shortDate = (date: Date, language: string) => {
  try {
    return new Intl.DateTimeFormat(language, { day: 'numeric', month: 'short' }).format(date);
  } catch {
    return new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short' }).format(date);
  }
};
