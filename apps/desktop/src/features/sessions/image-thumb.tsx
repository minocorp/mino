import { useEffect, useState } from "react";
import { ImageIcon } from "lucide-react";

import { useWorkspace } from "./use-workspace";
import type { DraftFile } from "./workspace";

type ImageThumbProps = {
  file: DraftFile;
};

export function ImageThumb({ file }: ImageThumbProps) {
  const { thumbnails } = useWorkspace();
  const [source, setSource] = useState<string | null>(null);
  const [hasFailed, setHasFailed] = useState(false);

  useEffect(() => {
    let isCurrent = true;
    thumbnails
      .of(file)
      .then((made) => isCurrent && setSource(made))
      .catch(() => isCurrent && setHasFailed(true));
    return () => {
      isCurrent = false;
    };
  }, [thumbnails, file.key]);

  return (
    <div className="flex size-14 items-center justify-center overflow-hidden rounded-lg bg-muted text-muted-foreground">
      {source ? (
        <img src={source} alt={file.name} className="size-full object-cover" />
      ) : (
        hasFailed && <ImageIcon className="size-4" />
      )}
    </div>
  );
}
