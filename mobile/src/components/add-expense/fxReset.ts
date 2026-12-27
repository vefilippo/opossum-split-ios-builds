/**
 * A rate typed by hand belongs to one pair of currencies (final review): picking another currency
 * for the expense starts over with the ECB rate, and the conversion box starts fresh, so neither a
 * typed rate nor the rate field's direction carries over to the new currency.
 */
import { useAddExpenseStore } from '@/store/addExpenseStore';

/** The expense's currency, forgetting a rate typed for the previous one. */
export const pickExpenseCurrency = (code: string) => {
  const { currency, actions } = useAddExpenseStore.getState();
  if (code !== currency) {
    actions.setFxManualRate(null);
  }
  actions.setCurrency(code);
};

/** The conversion box's identity: a new pair of currencies mounts a fresh box. */
export const fxBoxKey = (currency: string, target: string) => `${currency}-${target}`;
