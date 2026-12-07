/** The dashboard's public address for absolute links in metadata, robots.txt and the sitemap. */
export const DEFAULT_PUBLIC_URL = 'https://pluginhealth.supertext.com';

export function publicBase(env: NodeJS.ProcessEnv = process.env): string {
  const set = env.COMMANDO_PUBLIC_URL?.trim();
  if (set && /^https:\/\/[^/\s]+\/?$/i.test(set)) return set.replace(/\/$/, '');
  return DEFAULT_PUBLIC_URL;
}
