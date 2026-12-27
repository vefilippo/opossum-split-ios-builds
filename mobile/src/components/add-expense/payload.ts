/**
 * What Save sends to `group.addOrEditExpense` / `user.addOrEditExpense`, built from the form
 * state exactly as `useSaveExpense` built it inline. Pure, so tests pin it: redesigning the form
 * must never change what reaches the server.
 */
import {
  getExpenseToSave,
  getFxSubmit,
  getRecurrenceToSave,
  type useAddExpenseStore,
} from '@/store/addExpenseStore';

type AddExpenseState = ReturnType<typeof useAddExpenseStore.getState>;

export const buildExpenseRequest = (
  state: AddExpenseState,
  expenseId: string | undefined,
  timeZone: string,
  /** The expense's calendar day, whose ECB rate applies when it is in another currency. */
  day: string,
) => {
  const input = {
    expenseId,
    name: state.description,
    currency: state.currency,
    amount: state.amount,
    splitType: state.splitType,
    ...getExpenseToSave(state),
    category: state.category,
    fileKey: state.fileKey,
    expenseDate: state.expenseDate,
    recurrence: getRecurrenceToSave(state, timeZone),
    // Another currency than it settles in: the server converts it (day and any typed rate)
    ...getFxSubmit(state, day),
  };
  return state.group ? { ...input, groupId: state.group.id } : input;
};
