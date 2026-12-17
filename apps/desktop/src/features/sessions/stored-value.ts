import { Store } from "@mino/client";

export function storedValue<T>(key: string, fallback: T): Store<T> {
  const saved = localStorage.getItem(key);
  const store = new Store<T>(saved === null ? fallback : (JSON.parse(saved) as T));
  store.subscribe(() => localStorage.setItem(key, JSON.stringify(store.get())));
  return store;
}
