export function phoneLink(address: string): string {
  return `mino://add?${new URLSearchParams({ address })}`;
}

export function phoneAddress(addresses: string[]): string | null {
  return addresses.find((address) => !address.includes(":")) ?? addresses[0] ?? null;
}
