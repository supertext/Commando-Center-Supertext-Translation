import type { MetadataRoute } from 'next';
import { publicBase } from '@/lib/public-url';

export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: `${publicBase()}/`, changeFrequency: 'monthly', priority: 1 }];
}
