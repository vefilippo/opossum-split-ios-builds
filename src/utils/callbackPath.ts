/**
 * Where to go after signing in, when it is a page on this site that sent the user here: connecting
 * an app (/oauth/authorize) or a group's invite link (/join-group?groupId=…). Only these relative
 * paths, so it can't send anyone elsewhere.
 */
export const getSafeCallbackPath = (value: unknown) =>
  'string' === typeof value &&
  !value.startsWith('//') &&
  (/^\/oauth\/[^\\\s]*$/.test(value) || /^\/join-group\?groupId=[A-Za-z0-9_-]+$/.test(value))
    ? value
    : null;
