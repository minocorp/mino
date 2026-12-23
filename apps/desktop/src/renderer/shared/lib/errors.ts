const IPC_PREFIX = /^Error invoking remote method '[^']+': /;
const NAME_PREFIX = /^\w*Error: /;

export function errorMessage(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  return text.replace(IPC_PREFIX, "").replace(NAME_PREFIX, "");
}

export function isUnknownMethod(error: unknown): boolean {
  return errorMessage(error).includes("unknown method");
}
