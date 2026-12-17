import { toast } from "@mino/ui/components/toast";

import { messageOf } from "./format";

export function notifyError(error: unknown): void {
  toast.add({ type: "error", title: messageOf(error) });
}
