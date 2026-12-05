// Commercial security is tied to the deployment tier as well as the Node build.
export function commercialSecurityRequired(e: Record<string, string | undefined>) {
  return e.NODE_ENV === "production" || e.APP_ENV === "production";
}

// Only an explicitly configured HTTPS origin is accepted; no wildcard or
// request-derived forwarded host. The setting is invalid with indexing on.
export function configuredPreviewOrigin(value: string | undefined, indexing: string | undefined): string | undefined {
  if (!value || indexing === "true") return undefined;
  try {
    const u = new URL(value);
    if (u.protocol !== "https:" || u.hostname.includes("*") || u.username || u.password || u.pathname !== "/" ||
        u.search || u.hash || (value !== u.origin && value !== u.origin + "/")) return undefined;
    return u.origin;
  } catch { return undefined; }
}

export function requestOriginAllowed(input: {
  origin: string | null;
  fetchSite: string | null;
  host: string | null;
  siteUrl: string;
  previewOrigin?: string;
  production: boolean;
}) {
  if (input.fetchSite === "cross-site") return false;
  // Origin-less server-to-server requests still require each route's own
  // authentication (e.g. signed payment webhooks and protected cron).
  if (input.origin === null) return true;
  if (input.origin === new URL(input.siteUrl).origin || input.origin === input.previewOrigin) return true;
  return !input.production && Boolean(input.host) && input.origin === "http://" + input.host;
}
