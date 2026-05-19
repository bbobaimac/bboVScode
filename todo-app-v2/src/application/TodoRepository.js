/**
 * Repository port — contract for any persistence adapter.
 * Infrastructure layer provides concrete implementations.
 *
 * @typedef {import("../domain/Todo.js").Todo} Todo
 *
 * @typedef {Object} TodoRepository
 * @property {() => Todo[]} findAll
 * @property {(todos: Todo[]) => void} save
 */

export {};
