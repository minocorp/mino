export type RpcError = {
  code: number;
  message: string;
};

export type RpcResponse = {
  id: number | null;
  result?: unknown;
  error?: RpcError;
};
