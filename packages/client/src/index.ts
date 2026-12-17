export { Connection, type Listener } from "./connection";
export { HostLink, type LinkState } from "./host-link";
export { ClientError, type RpcError } from "./jsonrpc";
export type { Link, LinkHandlers, OpenLink } from "./link";
export {
  REVISION,
  isTailnetEndpoint,
  type Host,
  type HostEndpoint,
  type InitializeResult,
  type Peer,
  type Status,
  type TailnetEndpoint,
  type TailscaleState,
  type TailscaleStatus,
  type Topic,
} from "./protocol";
export { tauriLink } from "./tauri";
