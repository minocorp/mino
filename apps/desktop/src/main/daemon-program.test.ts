import { expect, test } from "bun:test";
import { mkdtemp, readdir, readFile, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { installDaemonProgram, withoutAppImage } from "./daemon-program";

async function programAt(contents: string): Promise<{ source: string; folder: string }> {
  const root = await mkdtemp(path.join(os.tmpdir(), "mino-program-"));
  const source = path.join(root, "mino-daemon");
  await writeFile(source, contents);
  return { source, folder: path.join(root, "bin") };
}

test("installs the daemon outside the app and keeps one path across updates", async () => {
  const { source, folder } = await programAt("one");
  const first = await installDaemonProgram(source, folder);
  await writeFile(source, "two");
  const second = await installDaemonProgram(source, folder);
  expect(second).toBe(first);
  expect(await readFile(second, "utf8")).toBe("two");
  expect(await readdir(folder)).toEqual(["mino-daemon"]);
});

test("leaves an identical daemon alone", async () => {
  const { source, folder } = await programAt("one");
  const target = await installDaemonProgram(source, folder);
  const { ino } = await stat(target);
  await installDaemonProgram(source, folder);
  expect((await stat(target)).ino).toBe(ino);
});

test("starts the daemon without the paths of a mounted AppImage", () => {
  const env = {
    APPDIR: "/tmp/.mount_Mino",
    APPIMAGE: "/home/me/Mino.AppImage",
    PATH: "/tmp/.mount_Mino:/tmp/.mount_Mino/usr/sbin:/usr/bin",
    LD_LIBRARY_PATH: "/tmp/.mount_Mino/usr/lib",
    HOME: "/home/me",
  };
  expect(withoutAppImage(env)).toEqual({ PATH: "/usr/bin", HOME: "/home/me" });
});

test("keeps the environment when there is no AppImage", () => {
  const env = { PATH: "/usr/bin", HOME: "/home/me" };
  expect(withoutAppImage(env)).toBe(env);
});
