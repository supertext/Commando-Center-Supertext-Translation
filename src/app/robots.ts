import type { MetadataRoute } from 'next';
import { publicBase } from '@/lib/public-url';

/** Only the public start page (`/`) may be crawled; everything else needs a sign-in anyway. */
export default function robots(): MetadataRoute.Robots {
  const base = publicBase();
  return {
    rules: { userAgent: '*', allow: ['/$'], disallow: ['/'] },
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
