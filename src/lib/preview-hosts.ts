const previewDomain = 'redtail.codes';

// Vite's leading dot matches the domain and all its subdomains.
export const previewHosts = [`.${previewDomain}`];

export function isPreviewHost(hostname: string) {
  return hostname === previewDomain || hostname.endsWith(`.${previewDomain}`);
}
