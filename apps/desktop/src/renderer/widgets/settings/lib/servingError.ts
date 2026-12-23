export interface ServingError {
  message: string;
  fix?: "install" | "open";
}

export function describeServingError(message: string): ServingError {
  if (message.includes("tailscale is not installed")) {
    return { message: "Install Tailscale on this computer first.", fix: "install" };
  }
  if (message.includes("(NeedsLogin)")) return { message: "Log in to Tailscale, then try again.", fix: "open" };
  if (/tailscale is not running|failed to connect to local tailscale/i.test(message)) {
    return { message: "Turn Tailscale on, then try again.", fix: "open" };
  }
  if (message.includes("invalid tailscale")) {
    return { message: "Tailscale gave an answer Mino can’t read. See the logs." };
  }
  return { message };
}
