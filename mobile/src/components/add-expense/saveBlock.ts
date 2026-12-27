import { type FxStatus, fxSaveBlocker } from '~/utils/fxStatus';

/**
 * What stops Save on an expense in another currency. A typed rate that isn't one disables Save,
 * as on the website (the box already says the rate is invalid); otherwise the website's blocker
 * ('loading', or the key of why there is no rate), shown in a dialog. Null: Save can go ahead.
 */
export const saveBlock = (status: FxStatus) =>
  status.invalid ? ('invalidRate' as const) : fxSaveBlocker(status);

/**
 * The store change when the server's main currency differs from the form's (changed on the
 * website while the app was open): the user's currency and the remembered one, nothing else, so
 * the draft stays. Null when nothing changes.
 */
export const freshCurrencyPatch = <U extends { currency: string }>(
  state: { currentUser: U | undefined; preferredCurrency: string | undefined },
  currency: string,
) => {
  if (!state.currentUser) {
    return null;
  }
  const current = state.preferredCurrency ?? state.currentUser.currency;
  if (current === currency && state.currentUser.currency === currency) {
    return null;
  }
  return { currentUser: { ...state.currentUser, currency }, preferredCurrency: currency };
};

/**
 * After the server refused a save with `fx_required` (it converts into a currency the form didn't
 * know): the store change from the fresh group currency, or else the fresh main currency. Null
 * when nothing differs, so the caller says the save failed instead of going quiet.
 */
export const fxRequiredPatch = <
  U extends { currency: string },
  G extends { defaultCurrency: string },
>(
  state: {
    currentUser: U | undefined;
    preferredCurrency: string | undefined;
    group?: G | undefined;
  },
  fresh: { userCurrency: string; groupCurrency?: string },
) => {
  if (state.group) {
    return fresh.groupCurrency && fresh.groupCurrency !== state.group.defaultCurrency
      ? { group: { ...state.group, defaultCurrency: fresh.groupCurrency } }
      : null;
  }
  return freshCurrencyPatch(state, fresh.userCurrency);
};
