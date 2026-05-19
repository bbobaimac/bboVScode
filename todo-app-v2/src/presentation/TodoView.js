// ============================================================
// 프레젠테이션 레이어 - TodoView (화면을 그리는 부분)
// ------------------------------------------------------------
// 사용자가 보는 화면을 그리고, 클릭/입력 같은 이벤트를 받아
// Service에게 전달합니다. localStorage 같은 저장 코드는
// 여기 한 줄도 없어야 합니다(클린 아키텍처 원칙).
// ============================================================

import { isOverdue, getTodayString } from "../domain/Todo.js";

/**
 * @typedef {import("../application/TodoService.js").TodoService} TodoService
 * @typedef {import("../application/TodoService.js").Filter} Filter
 * @typedef {import("../domain/Todo.js").Todo} Todo
 * @typedef {import("../domain/Todo.js").Priority} Priority
 */

// 중요도 값(영문) → 사용자가 보는 한글 라벨로 바꿔주는 표입니다.
const PRIORITY_LABEL = {
  high: "높음",
  medium: "보통",
  low: "낮음",
};

export class TodoView {
  /**
   * @param {Object} deps
   * @param {TodoService} deps.service  의존성 주입: 외부에서 만들어진 서비스를 받아 씁니다
   * @param {HTMLElement} deps.root     이 화면이 그려질 최상위 DOM 요소
   */
  constructor({ service, root }) {
    this.service = service;
    this.root = root;

    /** @type {Filter} */
    this.filter = "all";  // 시작 시 보이는 필터(전체)

    this.#cacheElements();   // 자주 쓰는 DOM 요소를 미리 찾아둡니다(성능)
    this.#bindEvents();      // 클릭/제출 같은 이벤트 연결
    // 데이터가 바뀌면 알아서 다시 그리도록 Service에 구독 신청합니다.
    this.service.subscribe(() => this.render());
    this.render();           // 첫 화면 그리기
  }

  /**
   * (내부) HTML에서 필요한 요소들을 찾아 변수에 담아둡니다.
   * 매번 querySelector를 부르지 않아도 되니까 더 빠르고, 코드도 짧아집니다.
   */
  #cacheElements() {
    this.form = /** @type {HTMLFormElement} */ (this.root.querySelector("#form"));
    this.input = /** @type {HTMLInputElement} */ (this.root.querySelector("#input"));
    // 마감일(date) 입력칸. 비워두면 마감일 없이 저장됩니다.
    this.dueInput = /** @type {HTMLInputElement} */ (this.root.querySelector("#due"));
    this.list = /** @type {HTMLUListElement} */ (this.root.querySelector("#list"));
    this.count = /** @type {HTMLElement} */ (this.root.querySelector("#count"));
    this.clearBtn = /** @type {HTMLButtonElement} */ (this.root.querySelector("#clearDone"));
    this.filterBtns = /** @type {NodeListOf<HTMLButtonElement>} */ (
      this.root.querySelectorAll(".filters button")
    );
  }

  /**
   * (내부) 사용자 행동(클릭, 폼 제출 등)에 반응할 함수들을 연결합니다.
   * 리스트 항목 클릭은 "이벤트 위임" 기법을 씁니다 — li 하나하나에
   * 핸들러를 붙이지 않고, 부모 ul에서 한 번만 받아 처리합니다.
   */
  #bindEvents() {
    // 폼 제출(Enter 또는 "추가" 버튼) → 할 일 추가
    this.form.addEventListener("submit", (e) => {
      e.preventDefault(); // 페이지 새로고침 막기
      // 마감일 칸이 비어 있으면 빈 문자열이 들어오는데, 우리는 "없음"을 null로
      // 다루기로 했으니 여기서 null로 바꿔서 서비스에 넘깁니다.
      const dueValue = this.dueInput.value || null;
      // priority는 사용자가 폼에서 고르지 않으므로 undefined → 도메인 기본값("보통")
      const added = this.service.addTodo(this.input.value, undefined, dueValue);
      if (added) {
        // 추가 성공 시 두 입력칸 모두 비워 다음 입력을 준비합니다.
        this.input.value = "";
        this.dueInput.value = "";
      }
    });

    // 리스트 안 클릭 → 클릭된 부분에 따라 분기
    this.list.addEventListener("click", (e) => {
      const target = /** @type {HTMLElement} */ (e.target);
      const li = target.closest("li[data-id]");
      if (!(li instanceof HTMLElement)) return;
      const id = li.dataset.id;
      if (!id) return;

      if (target.matches(".delete")) {
        // ✕ 버튼: 삭제
        this.service.deleteTodo(id);
      } else if (target.matches('input[type="checkbox"]')) {
        // 체크박스: 완료 토글
        this.service.toggleTodo(id);
      } else if (target.matches(".priority-badge")) {
        // 중요도 배지: 다음 단계로 순환
        this.service.cyclePriority(id);
      }
    });

    // 필터 버튼(전체/진행중/완료)
    this.filterBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const next = /** @type {Filter} */ (btn.dataset.filter);
        if (!next) return;
        this.filter = next;
        this.render();
      });
    });

    // "완료 항목 삭제" 버튼
    this.clearBtn.addEventListener("click", () => {
      const doneCount = this.service.getTotalCount() - this.service.getRemainingCount();
      if (doneCount === 0) return; // 지울 게 없으면 무시
      if (!confirm(`완료된 ${doneCount}개 항목을 삭제할까요?`)) return;
      this.service.clearCompleted();
    });
  }

  /**
   * 화면 전체를 다시 그립니다.
   * Service가 바뀔 때마다 자동으로 불립니다.
   */
  render() {
    this.#renderFilterButtons();
    this.#renderList();
    this.#renderCount();
  }

  /** (내부) 어느 필터가 선택됐는지 active 클래스를 토글 */
  #renderFilterButtons() {
    this.filterBtns.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.filter === this.filter);
    });
  }

  /** (내부) 할 일 목록을 그립니다(비어 있으면 안내 메시지) */
  #renderList() {
    const visible = this.service.getTodos(this.filter);
    const total = this.service.getTotalCount();

    if (visible.length === 0) {
      // 보여줄 게 없으면 상황에 맞는 메시지
      const message = total === 0 ? "할 일이 없습니다 ✨" : "표시할 항목이 없습니다";
      this.list.innerHTML = `<li class="empty">${message}</li>`;
      return;
    }

    // "오늘" 날짜를 한 번만 계산해서 모든 항목에 공유합니다.
    // 항목마다 매번 new Date()를 만들 필요가 없으니 더 효율적이고,
    // 같은 렌더 안에서는 모든 항목이 같은 기준일을 사용해 일관됩니다.
    const today = getTodayString();

    // 기존 li들을 통째로 새 li들로 교체합니다.
    this.list.replaceChildren(...visible.map((t) => this.#createItem(t, today)));
  }

  /**
   * (내부) 할 일 하나에 해당하는 <li> 요소를 만듭니다.
   * innerHTML 대신 createElement를 쓰는 이유: 사용자가 입력한 텍스트가
   * HTML로 해석되어 보안 문제(XSS)가 생기는 것을 막기 위해서입니다.
   *
   * @param {Todo} todo  화면에 그릴 할 일
   * @param {string} today 오늘 날짜 문자열("YYYY-MM-DD") — 연체 여부 비교 기준
   */
  #createItem(todo, today) {
    const li = document.createElement("li");
    li.dataset.id = todo.id;
    if (todo.done) li.classList.add("done");
    // 마감일이 지났고 아직 완료 전이라면 빨간 띠(.overdue)를 둘러
    // 사용자가 한눈에 알아볼 수 있게 합니다.
    if (isOverdue(todo, today)) li.classList.add("overdue");

    // 체크박스
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = todo.done;

    // 중요도 배지(클릭하면 다음 단계로 순환)
    const badge = document.createElement("button");
    badge.type = "button";
    badge.className = `priority-badge priority-${todo.priority}`;
    badge.textContent = PRIORITY_LABEL[todo.priority];
    badge.title = "클릭하면 중요도가 바뀝니다";

    // 할 일 내용
    const text = document.createElement("span");
    text.className = "text";
    text.textContent = todo.text;

    // 삭제 버튼
    const del = document.createElement("button");
    del.type = "button";
    del.className = "delete";
    del.title = "삭제";
    del.textContent = "✕";

    // li 자식 요소들을 모읍니다. 마감일이 있는 경우에만 마감일 표시 span을
    // 텍스트 옆에 끼워 넣어, 마감일이 없을 때는 깔끔하게 비워둡니다.
    li.append(checkbox, badge, text);
    if (todo.dueDate) {
      const due = document.createElement("span");
      due.className = "due-text";
      // textContent로 넣어 사용자가 입력한 문자열이 HTML로 해석되지 않도록 안전 처리
      due.textContent = `📅 ${todo.dueDate}`;
      li.append(due);
    }
    li.append(del);
    return li;
  }

  /** (내부) 남은 할 일 개수 표시 */
  #renderCount() {
    this.count.textContent = `${this.service.getRemainingCount()}개 남음`;
  }
}
