// ============================================================
// 애플리케이션 레이어 - TodoService (할 일 서비스)
// ------------------------------------------------------------
// "할 일 추가하기", "완료 표시하기" 같은 사용자 동작(유스케이스)을
// 처리하는 곳입니다. 이 파일은 "어떻게 저장하는지"(localStorage인지
// 서버인지)도 모르고, "어떻게 화면에 그릴지"도 모릅니다.
//
// Observer 패턴: 데이터가 바뀔 때마다 등록된 구독자(View)들에게
// "바뀌었어!" 하고 알려줍니다. 그러면 View가 알아서 다시 그립니다.
// ============================================================

import {
  createTodo,
  toggleDone,
  cyclePriority,
  normalizeText,
  ensurePriority,
  ensureDueDate,
} from "../domain/Todo.js";

/**
 * @typedef {import("../domain/Todo.js").Todo} Todo
 * @typedef {import("../domain/Todo.js").Priority} Priority
 * @typedef {import("./TodoRepository.js").TodoRepository} TodoRepository
 * @typedef {"all" | "active" | "done"} Filter
 * @typedef {() => void} Listener
 */

export class TodoService {
  /** @param {TodoRepository} repository */
  constructor(repository) {
    /** @type {TodoRepository} */
    this.repository = repository;

    // 저장소에서 데이터를 꺼내옵니다.
    // 옛날 버전 데이터에는 priority/dueDate 필드가 없을 수 있으니
    // ensurePriority, ensureDueDate로 한 번씩 보정해 줍니다.
    // 이렇게 해 두면 새 기능이 옛날 데이터에서도 안전하게 동작합니다.
    /** @type {Todo[]} */
    this.todos = repository.findAll().map(ensurePriority).map(ensureDueDate);

    // 변화를 알려주고 싶은 대상들의 목록입니다.
    /** @type {Set<Listener>} */
    this.listeners = new Set();
  }

  /**
   * 새 할 일을 추가합니다.
   * 빈 문자열이면 추가하지 않고 false를 돌려줍니다.
   *
   * @param {string} text       할 일 내용(앞뒤 공백은 자동으로 잘림)
   * @param {Priority} [priority] 생략하면 도메인의 기본값("보통")이 들어갑니다
   * @param {string | null} [dueDate] 마감일("YYYY-MM-DD") 또는 null/생략(마감일 없음)
   * @returns {boolean} 추가했으면 true, 빈 입력이면 false
   */
  addTodo(text, priority, dueDate) {
    const normalized = normalizeText(text);
    if (normalized === null) return false;

    // 새 할 일은 목록 맨 앞에 끼워 넣습니다(최신순 표시).
    // dueDate가 잘못된 형식이면 createTodo 내부에서 null로 안전 처리합니다.
    this.todos = [createTodo({ text: normalized, priority, dueDate }), ...this.todos];
    this.#persistAndNotify();
    return true;
  }

  /**
   * 완료 상태를 뒤집습니다(체크 ↔ 해제).
   * @param {string} id
   */
  toggleTodo(id) {
    this.todos = this.todos.map((t) => (t.id === id ? toggleDone(t) : t));
    this.#persistAndNotify();
  }

  /**
   * 중요도를 다음 단계로 바꿉니다(보통 → 높음 → 낮음 → 보통 ...).
   * @param {string} id
   */
  cyclePriority(id) {
    this.todos = this.todos.map((t) => (t.id === id ? cyclePriority(t) : t));
    this.#persistAndNotify();
  }

  /**
   * 한 항목을 삭제합니다.
   * @param {string} id
   */
  deleteTodo(id) {
    this.todos = this.todos.filter((t) => t.id !== id);
    this.#persistAndNotify();
  }

  /**
   * 완료된 항목들을 한꺼번에 지웁니다.
   * @returns {number} 지운 개수
   */
  clearCompleted() {
    const before = this.todos.length;
    this.todos = this.todos.filter((t) => !t.done);
    const removed = before - this.todos.length;
    if (removed > 0) this.#persistAndNotify();
    return removed;
  }

  /**
   * 필터에 맞는 할 일들을 돌려줍니다(전체 / 진행중 / 완료).
   * @param {Filter} filter
   * @returns {Todo[]}
   */
  getTodos(filter) {
    if (filter === "active") return this.todos.filter((t) => !t.done);
    if (filter === "done") return this.todos.filter((t) => t.done);
    return this.todos.slice(); // 외부에서 함부로 못 바꾸도록 복사본을 줌
  }

  /** @returns {number} 아직 완료 안 된 개수 */
  getRemainingCount() {
    return this.todos.filter((t) => !t.done).length;
  }

  /** @returns {number} 전체 개수 */
  getTotalCount() {
    return this.todos.length;
  }

  /**
   * "변경이 있을 때마다 알려줘"라고 등록합니다(Observer 패턴).
   * 반환값을 호출하면 구독을 해지할 수 있습니다.
   *
   * @param {Listener} listener
   * @returns {() => void} 구독 해지 함수
   */
  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * (내부 전용) 저장하고, 구독자들에게 변화 알림을 보냅니다.
   * # 표시는 "이 클래스 밖에서는 못 부르는 비공개 메서드"라는 뜻입니다.
   */
  #persistAndNotify() {
    this.repository.save(this.todos);
    this.listeners.forEach((l) => l());
  }
}
