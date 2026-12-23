const WEB_PROTOCOLS = new Set(["http:", "https:", "mailto:"]);

export function isWebLink(target: string): boolean {
  return URL.canParse(target) && WEB_PROTOCOLS.has(new URL(target).protocol);
}
