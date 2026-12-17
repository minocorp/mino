import { splitPath } from "./format";

type FileNameProps = {
  path: string;
};

export function FileName({ path }: FileNameProps) {
  const { folder, name } = splitPath(path);

  return (
    <span className="flex min-w-0 flex-1 gap-2">
      <span className="truncate">{name}</span>
      <span className="min-w-0 flex-1 truncate text-muted-foreground">{folder}</span>
    </span>
  );
}
