import { Store } from "@mino/client";

export function storedValue<T>(key: string, fallback: T, saved: (value: T) => T = (value) => value): Store<T> {
  const store = new Store<T>(loaded(key) ?? fallback);
  store.subscribe(() => localStorage.setItem(key, JSON.stringify(saved(store.get()))));
  return store;
}

function loaded<T>(key: string): T | null {
  try {
    const text = localStorage.getItem(key);
    return text === null ? null : (JSON.parse(text) as T);
  } catch {
    return null;
  }
}
