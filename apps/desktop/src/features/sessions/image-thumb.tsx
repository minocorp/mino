import { useFileData } from "./use-file-data";
import type { DraftFile } from "./workspace";

type ImageThumbProps = {
  host: string;
  file: DraftFile;
};

export function ImageThumb({ host, file }: ImageThumbProps) {
  const data = useFileData(host, file);

  return (
    <div className="size-14 overflow-hidden rounded-lg bg-muted">
      {data && (
        <img src={`data:${file.mediaType};base64,${data}`} alt={file.name} className="size-full object-cover" />
      )}
    </div>
  );
}
