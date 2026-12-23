import { chmod, mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";

const REPLACED_MARK = ".replaced-";

export async function installDaemonProgram(source: string, folder: string): Promise<string> {
  const target = path.join(folder, path.basename(source));
  const program = await readFile(source);
  const installed = await readFile(target).catch(() => null);
  if (!installed?.equals(program)) {
    await mkdir(folder, { recursive: true });
    const staged = `${target}.new`;
    await writeFile(staged, program);
    await chmod(staged, 0o755);
    if (installed) await rename(target, `${target}${REPLACED_MARK}${Date.now()}`);
    await rename(staged, target);
  }
  await removeReplaced(folder);
  return target;
}

async function removeReplaced(folder: string): Promise<void> {
  const names = await readdir(folder);
  const replaced = names.filter((name) => name.includes(REPLACED_MARK));
  await Promise.all(replaced.map((name) => rm(path.join(folder, name), { force: true }).catch(() => {})));
}

export function withoutAppImage(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const mount = env.APPDIR;
  if (!mount) return env;
  const { APPDIR: _dir, APPIMAGE: _file, ARGV0: _name, OWD: _folder, ...rest } = env;
  const kept = Object.entries(rest).flatMap(([name, value]) => {
    if (!value?.includes(mount)) return [[name, value]];
    const outside = value.split(path.delimiter).filter((part) => part && !part.startsWith(mount));
    return outside.length > 0 ? [[name, outside.join(path.delimiter)]] : [];
  });
  return Object.fromEntries(kept);
}
