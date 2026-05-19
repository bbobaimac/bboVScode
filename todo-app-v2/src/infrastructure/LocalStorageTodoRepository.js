/**
 * @typedef {import("../domain/Todo.js").Todo} Todo
 * @typedef {import("../application/TodoRepository.js").TodoRepository} TodoRepository
 */

/** @implements {TodoRepository} */
export class LocalStorageTodoRepository {
  /** @param {string} storageKey */
  constructor(storageKey) {
    this.storageKey = storageKey;
  }

  /** @returns {Todo[]} */
  findAll() {
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  /** @param {Todo[]} todos */
  save(todos) {
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(todos));
    } catch (err) {
      console.warn("[LocalStorageTodoRepository] save failed:", err);
    }
  }
}
