import type { MetadataRoute } from 'next';
import { publicBase } from '@/lib/public-url';

export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: `${publicBase()}/login`, changeFrequency: 'monthly', priority: 1 }];
}
