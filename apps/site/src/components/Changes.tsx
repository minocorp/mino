import type { FileChange } from "@mino/proto";

import { fileName, filesChanged } from "@/demo/words";

import css from "./Changes.module.css";
import { LineCounts } from "./Status";

export function Changes({ files }: { files: FileChange[] }) {
  return (
    <div class={css.changes}>
      <div class={css.total}>
        <span>{filesChanged(files)}</span>
        <LineCounts files={files} />
      </div>
      {files.map((file) => (
        <div key={file.path} class={css.file}>
          <span class={css.name}>{fileName(file.path)}</span>
          <LineCounts files={[file]} />
        </div>
      ))}
    </div>
  );
}
