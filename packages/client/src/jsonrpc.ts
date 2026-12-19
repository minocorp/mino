export const METHOD_NOT_FOUND = -32601;

export type RpcError = {
  code: number;
  message: string;
  data?: unknown;
};

export type Message = {
  id?: unknown;
  method?: unknown;
  params?: unknown;
  result?: unknown;
  error?: unknown;
};

export class ClientError extends Error {
  readonly code: number | undefined;
  readonly data: unknown;

  constructor(message: string, code?: number, data?: unknown) {
    super(message);
    this.name = "ClientError";
    this.code = code;
    this.data = data;
  }

  static from(error: RpcError): ClientError {
    return new ClientError(error.message, error.code, error.data);
  }
}

export function isUnknownMethod(error: unknown): boolean {
  return error instanceof ClientError && error.code === METHOD_NOT_FOUND;
}

export function parseRecord(text: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(text);
    return isRecord(value) ? value : null;
  } catch {
    return null;
  }
}

export function parseMessage(line: string): Message | null {
  return parseRecord(line);
}

export function isRpcError(value: unknown): value is RpcError {
  return isRecord(value) && typeof value.code === "number" && typeof value.message === "string";
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
