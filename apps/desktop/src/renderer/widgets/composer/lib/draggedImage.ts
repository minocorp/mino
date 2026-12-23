export function draggedImageUrl(data: DataTransfer | null): string | null {
  if (!data || data.types.includes("Files")) return null;
  const { body } = new DOMParser().parseFromString(data.getData("text/html"), "text/html");
  const [image, ...others] = body.querySelectorAll("img");
  if (!image || others.length > 0 || body.textContent.trim()) return null;
  return image.getAttribute("src");
}
