/**
 * The Activity line for an expense whose rate was typed by hand (0.8 call 8), from the website's
 * fxActivityLine, with the app's keys.
 */
import { type ConvertedFields, fxActivityLine } from '~/utils/fxView';

import { appFxKey } from '@/lib/fx/text';

type Money = (cents: number, currency: string) => string;

export const activityFxLine = (expense: ConvertedFields, userId: number, money: Money) => {
  const line = fxActivityLine(expense, userId, money);
  return line
    ? {
        key: appFxKey(line.key) as 'fx.activity.line' | 'fx.activity.lineYou',
        values: line.values as Record<string, string>,
      }
    : null;
};
