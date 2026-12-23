const UNNAMED_IMAGE = /^image\.(\w+)$/;
const PASTED_IMAGE = /^Pasted image (\d+)\./;

export function namePastedFiles(files: File[], takenNames: string[]): File[] {
  let last = Math.max(0, ...takenNames.map((name) => Number(PASTED_IMAGE.exec(name)?.[1] ?? 0)));
  return files.map((file) => {
    const extension = UNNAMED_IMAGE.exec(file.name)?.[1];
    if (!extension) return file;
    last += 1;
    return new File([file], `Pasted image ${last}.${extension}`, { type: file.type });
  });
}
