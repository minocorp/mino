import { useState } from "react";
import type { ShownImage } from "@mino/proto";

import { useUploadedImage } from "@/shared/api/uploadedImage";
import { ImageViewer } from "@/shared/ui/ImageViewer";
import { useTranscript } from "../model/TranscriptContext";

const MAX_HEIGHT = 400;

export function ShownImages({ images }: { images: ShownImage[] }) {
  return (
    <div className="flex items-start gap-3">
      {images.map((image) => (
        <Shown key={image.id} image={image} />
      ))}
    </div>
  );
}

function Shown({ image }: { image: ShownImage }) {
  const { host } = useTranscript();
  const loaded = useUploadedImage(host, image);
  const [isViewing, setIsViewing] = useState(false);
  const source = loaded.state === "ready" ? loaded.url : null;
  const { caption, width, height } = image;
  const ratio = width / height;

  return (
    <figure
      data-testid="shown-image"
      style={{ flex: `${ratio} 1 0`, maxWidth: Math.min(width, ratio * MAX_HEIGHT) }}
      className="flex min-w-0 flex-col gap-1.5"
    >
      <button
        type="button"
        aria-label={`View ${caption}`}
        disabled={!source}
        onClick={() => setIsViewing(true)}
        style={{ aspectRatio: ratio }}
        className="cursor-pointer overflow-hidden rounded-lg border border-border bg-secondary text-xs text-muted-foreground"
      >
        {source && <img src={source} alt={caption} className="block w-full" />}
        {loaded.state === "failed" && "This image could not be loaded"}
      </button>
      <figcaption title={caption} className="truncate text-xs text-muted-foreground">
        {caption}
      </figcaption>
      <ImageViewer source={isViewing ? source : null} name={caption} onClose={() => setIsViewing(false)} />
    </figure>
  );
}
