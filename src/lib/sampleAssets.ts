const SAMPLE_PATH_RE = /^\/src\/assets\/images\/[A-Za-z0-9_.-]+\.(jpg|jpeg|png|webp)$/i;

export function canonicalSamplePath(url: string): string | null {
  if (SAMPLE_PATH_RE.test(url)) return url;
  const base = import.meta.env.BASE_URL;
  if (base !== '/' && url.startsWith(base)) {
    const path = `/${url.slice(base.length)}`;
    if (SAMPLE_PATH_RE.test(path)) return path;
  }
  return null;
}

export function resolveSampleUrl(url: string): string {
  const path = canonicalSamplePath(url);
  return path ? `${import.meta.env.BASE_URL}${path.slice(1)}` : url;
}
