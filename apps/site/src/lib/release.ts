const LATEST_RELEASE = "https://api.github.com/repos/minocorp/mino/releases/latest";

export interface Download {
  os: "mac" | "windows" | "linux";
  name: string;
  detail: string;
  url: string;
  size: string;
}

interface Asset {
  name: string;
  size: number;
  browser_download_url: string;
}

const INSTALLERS = [
  { os: "mac", name: "Mac", detail: "Apple silicon", suffix: "-mac-arm64.dmg" },
  { os: "windows", name: "Windows", detail: "64-bit. Not signed yet, so Windows asks before it opens", suffix: "-win-x64.exe" },
  { os: "linux", name: "Linux", detail: "x86-64 AppImage", suffix: "-linux-x86_64.AppImage" },
] as const;

export async function latestRelease(): Promise<{ version: string; downloads: Download[] }> {
  const token = process.env.GITHUB_TOKEN;
  const response = await fetch(LATEST_RELEASE, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!response.ok) throw new Error(`could not read the latest release: ${response.status}`);
  const release = (await response.json()) as { tag_name: string; assets: Asset[] };

  const downloads = INSTALLERS.map(({ suffix, ...installer }) => {
    const asset = release.assets.find(({ name }) => name.endsWith(suffix));
    if (!asset) throw new Error(`release ${release.tag_name} has no ${suffix}`);
    return { ...installer, url: asset.browser_download_url, size: `${Math.round(asset.size / 1_000_000)} MB` };
  });
  return { version: release.tag_name.replace(/^v/, ""), downloads };
}
