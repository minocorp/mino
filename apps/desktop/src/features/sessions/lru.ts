export class Lru<K, V> {
  readonly #items = new Map<K, V>();
  readonly #limit: number;
  readonly #onForget: (value: V) => void;

  constructor(limit: number, onForget: (value: V) => void = () => undefined) {
    this.#limit = limit;
    this.#onForget = onForget;
  }

  get(key: K): V | undefined {
    const value = this.#items.get(key);
    if (value !== undefined) {
      this.#items.delete(key);
      this.#items.set(key, value);
    }
    return value;
  }

  set(key: K, value: V): void {
    this.delete(key);
    this.#items.set(key, value);
    for (const [oldest, forgotten] of this.#items) {
      if (this.#items.size <= this.#limit) {
        break;
      }
      this.#items.delete(oldest);
      this.#onForget(forgotten);
    }
  }

  delete(key: K): void {
    const known = this.#items.get(key);
    if (known !== undefined && this.#items.delete(key)) {
      this.#onForget(known);
    }
  }
}
