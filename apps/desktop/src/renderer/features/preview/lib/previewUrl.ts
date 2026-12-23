const LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]"];

export function toPreviewUrl(address: string): string | null {
  const trimmed = address.trim();
  const candidate = /^https?:\/\//.test(trimmed) ? trimmed : `http://${trimmed}`;
  if (!URL.canParse(candidate)) return null;
  const { hostname, href } = new URL(candidate);
  return LOCAL_HOSTS.includes(hostname) ? href : null;
}
