/**
 * Why checking an email code failed: a real rejection is "That code is wrong or has expired";
 * no connection (status 0) or a server error keeps its own message, so nobody is told a right
 * code is wrong. 429 is handled before this, as a lockout.
 */
export const codeErrorKind = (status: number): 'wrong_code' | 'other' =>
  400 <= status && 500 > status ? 'wrong_code' : 'other';
