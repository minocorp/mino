export type Schedule = (flush: () => void) => void;

export class Store<T> {
  readonly #listeners = new Set<() => void>();
  readonly #schedule: Schedule | null;
  #value: T;
  #isPending = false;

  constructor(value: T, schedule: Schedule | null = null) {
    this.#value = value;
    this.#schedule = schedule;
  }

  readonly get = (): T => this.#value;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  };

  set(value: T): void {
    if (Object.is(this.#value, value)) {
      return;
    }
    this.#value = value;
    if (!this.#schedule) {
      this.#notify();
      return;
    }
    if (this.#isPending) {
      return;
    }
    this.#isPending = true;
    this.#schedule(() => {
      this.#isPending = false;
      this.#notify();
    });
  }

  update(change: (value: T) => T): void {
    this.set(change(this.#value));
  }

  #notify(): void {
    for (const listener of this.#listeners) {
      listener();
    }
  }
}
