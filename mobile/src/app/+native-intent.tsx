import { appPathForLink } from '@/lib/linkRoute';

/** split.opossum.tech links (App Links, B3c) open the matching app screen. */
export const redirectSystemPath = ({ path }: { path: string; initial: boolean }) =>
  appPathForLink(path);
