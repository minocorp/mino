import type { RpcResponse } from "./jsonrpc";

export type Transport = (request: unknown) => Promise<RpcResponse>;
