import { describe, expect, it } from 'vitest';
import { DEFAULT_PUBLIC_URL, publicBase } from '@/lib/public-url';
import robots from '@/app/robots';
import sitemap from '@/app/sitemap';

describe('public address and crawling', () => {
  it('uses COMMANDO_PUBLIC_URL when it is an https origin', () => {
    expect(publicBase({ COMMANDO_PUBLIC_URL: 'https://health.example.ch/' } as unknown as NodeJS.ProcessEnv)).toBe('https://health.example.ch');
    expect(publicBase({ COMMANDO_PUBLIC_URL: 'http://health.example.ch' } as unknown as NodeJS.ProcessEnv)).toBe(DEFAULT_PUBLIC_URL);
    expect(publicBase({} as unknown as NodeJS.ProcessEnv)).toBe(DEFAULT_PUBLIC_URL);
  });

  it('lets crawlers see only the start page', () => {
    const r = robots();
    expect(r.rules).toEqual({ userAgent: '*', allow: ['/login$'], disallow: ['/'] });
    expect(sitemap().map((e) => e.url)).toEqual([`${publicBase()}/login`]);
  });
});
