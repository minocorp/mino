import type { InlineReviewComment } from "@mino/state";

export const REVIEW_FILE = "src/cart/total.ts";

export interface DiffRow {
  sign: "+" | "-" | " ";
  text: string;
  line: number;
}

const FIRST_DIFF = `
 import type { Rate } from "@/lib/rate";
 
 export interface CartLine {
-  price: number;
+  cents: number;
   quantity: number;
 }
 
 export function cartTotal(lines: CartLine[], rate: Rate) {
-  let total = 0;
-  for (const line of lines) total += round(line.price * line.quantity);
-  return round(total + total * rate);
+  const cents = lines.reduce((sum, line) => sum + line.cents * line.quantity, 0);
+  const tax = Math.round(cents * rate);
+  return cents + tax;
 }`;

const REVIEWED_DIFF = FIRST_DIFF.replace(
  ' import type { Rate } from "@/lib/rate";',
  '+import { roundHalfEven } from "@/lib/money";\n import type { Rate } from "@/lib/rate";',
).replace("Math.round(", "roundHalfEven(");

function parse(diff: string): DiffRow[] {
  let oldLine = 0;
  let newLine = 0;
  return diff
    .slice(1)
    .split("\n")
    .map((raw) => {
      const sign = raw[0] as DiffRow["sign"];
      if (sign !== "+") oldLine += 1;
      if (sign !== "-") newLine += 1;
      return { sign, text: raw.slice(1), line: sign === "-" ? oldLine : newLine };
    });
}

export const FIRST_ROWS = parse(FIRST_DIFF);
export const REVIEWED_ROWS = parse(REVIEWED_DIFF);

export function countRows(rows: DiffRow[], sign: "+" | "-"): number {
  return rows.filter((row) => row.sign === sign).length;
}

export const SAMPLE_COMMENT = comment(10, "new", "Round half to even here. Finance does it that way.");

export function comment(line: number, side: "old" | "new", text: string): InlineReviewComment {
  return { id: `${side}-${line}`, file: REVIEW_FILE, line, side, text, createdAtMs: 0 };
}

export function isSampleComment({ id, text }: InlineReviewComment): boolean {
  return id === SAMPLE_COMMENT.id && text === SAMPLE_COMMENT.text;
}
