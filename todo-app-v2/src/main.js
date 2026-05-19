import { LocalStorageTodoRepository } from "./infrastructure/LocalStorageTodoRepository.js";
import { TodoService } from "./application/TodoService.js";
import { TodoView } from "./presentation/TodoView.js";

const STORAGE_KEY = "todo-app-v2:items";

const repository = new LocalStorageTodoRepository(STORAGE_KEY);
const service = new TodoService(repository);
const root = document.querySelector(".app");

if (!(root instanceof HTMLElement)) {
  throw new Error("root element .app not found");
}

new TodoView({ service, root });
