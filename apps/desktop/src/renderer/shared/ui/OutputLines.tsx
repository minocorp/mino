import { cn } from "cn";

const LINE_TONES: Record<string, string> = {
  "+": "text-success",
  "-": "text-destructive",
  $: "text-foreground",
};

export function OutputLines({ text }: { text: string }) {
  return (text || "(no output)").split("\n").map((line, index) => (
    <div key={index} className={cn("min-h-[20px] text-muted-foreground", LINE_TONES[line[0]])}>
      {line}
    </div>
  ));
}
