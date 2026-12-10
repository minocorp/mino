import { invoke } from "@tauri-apps/api/core";

import type { RpcResponse } from "./jsonrpc";
import type { Transport } from "./transport";

export function tauriTransport(): Transport {
  return (request) => invoke<RpcResponse>("rpc", { request });
}
