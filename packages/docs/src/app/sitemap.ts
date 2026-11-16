import type { MetadataRoute } from 'next';
import type { PageMapItem } from 'nextra';
import { getPageMap } from 'nextra/page-map';
import { withTrailingSlash } from 'ufo';

export const dynamic = 'force-static';

function collectRoutes(items: PageMapItem[]): string[] {
  return items.flatMap((item) => {
    if ('children' in item) return collectRoutes(item.children);
    if ('route' in item) return [item.route];
    return [];
  });
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  return collectRoutes(await getPageMap()).map((route) => ({
    url: `https://foxact.skk.moe${withTrailingSlash(route)}`
  }));
}
