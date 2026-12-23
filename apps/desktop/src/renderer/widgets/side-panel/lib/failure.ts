import { errorMessage, isUnknownMethod } from "@/shared/lib/errors";

export function describeFailure(error: unknown): string {
  return isUnknownMethod(error)
    ? "This computer runs an older Mino. Update Mino there to view files."
    : errorMessage(error);
}
