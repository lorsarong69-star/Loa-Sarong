function normalizeSiteBaseUrl(rawUrl: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!/^https?:\/\//i.test(trimmed)) {
    return 'https://samlengstudio.app';
  }
  return trimmed.replace(/\/+$/, '');
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildRobotsTxt(siteBaseUrl: string): string {
  const base = normalizeSiteBaseUrl(siteBaseUrl);
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /api/',
    '',
    `Sitemap: ${base}/sitemap.xml`,
    '',
  ].join('\n');
}

export function buildSitemapXml(siteBaseUrl: string, lastModIso?: string): string {
  const base = normalizeSiteBaseUrl(siteBaseUrl);
  const lastMod = (lastModIso || new Date().toISOString()).slice(0, 10);
  const safeLoc = escapeXml(`${base}/`);
  const safeLastMod = escapeXml(lastMod);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    '  <url>',
    `    <loc>${safeLoc}</loc>`,
    `    <lastmod>${safeLastMod}</lastmod>`,
    '    <changefreq>weekly</changefreq>',
    '    <priority>1.0</priority>',
    '  </url>',
    '</urlset>',
    '',
  ].join('\n');
}
