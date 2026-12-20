/* ==========================================================================
   Visual Page Editor (?edit=1) — 글자 클릭 수정 · 블록 클릭 삭제
   주소 끝에 ?edit=1 을 붙였을 때만 켜집니다 (일반 방문자에게는 아무 UI도 없음).

   동작 방식
   - 이 파일은 data.js·app.js보다 먼저 로드되어, app.js가 화면을 그리기 전의
     index.html 원본을 복제해 둡니다. 정적 요소에는 data-ve-id 번호를 붙여
     화면의 요소와 원본 복제본의 요소를 1:1로 연결합니다.
   - 「index.html 저장」은 원본 복제본에 수정·삭제를 다시 적용해 내려받습니다.
     그래서 app.js가 그린 표·카드·진단 결과가 파일에 섞여 들어가지 않습니다.
   - app.js가 그리는 영역(학과 목록, 조합 카드, 전략 안내 등)의 수정은 파일에
     저장할 수 없으므로 「변경 내역」에만 기록됩니다 (data.js·app.js에서 고쳐야 함).
   ========================================================================== */

(function () {
  const params = new URLSearchParams(window.location.search);
  if (params.get("edit") !== "1") return;

  const EDITOR_ATTR = "data-ve-ui";
  const ID_ATTR = "data-ve-id";

  // app.js가 innerHTML/textContent로 다시 그리는 컨테이너 (안의 수정은 파일에 저장 불가)
  const DYNAMIC_IDS = [
    "kpiStrip", "presetButtons", "presetNoteBanner", "portfolioSlots", "diagnosticPanel",
    "savedCombosWrap", "savedCombosTitle", "savedCombosList",
    "top5Title", "top5Desc", "top5List", "univBars", "univBarHint",
    "groupTabs", "univFilterChips", "statusFilterChips", "tableCountInfo",
    "deptTableBody", "mobileDeptList", "excludedCount", "excludedBody",
    "strategyGuideGrid", "strategyCheckpointList",
    "schedDdayBadges", "schedTodaySubtitle", "schedHelperText", "schedCalendarGrid",
    "schedTimelineWrap", "schedSelectedDateBody", "schedTodoList", "schedEventModal",
    "modalTitle", "modalSub", "modalBody", "modalFoot", "toast"
  ];

  // ---------- 1) app.js 실행 전: 정적 요소 번호 매기기 + 원본 복제 ----------
  let seq = 0;
  document.querySelectorAll("body *").forEach((el) => {
    if (el.tagName === "SCRIPT") return;
    el.setAttribute(ID_ATTR, String(++seq));
  });
  const pristineDoc = document.documentElement.cloneNode(true);

  // ---------- 상태 ----------
  let currentMode = "text"; // 'text' | 'delete'
  let activeTextEl = null;
  let activeTextBeforeHtml = "";
  let selectedDeleteEl = null;
  const changes = []; // { type, veId|null, section, label, snippet, before, after, beforeHtml, afterHtml, el, prevDisplay }

  // ---------- 공통 도우미 (app.js 내부 함수에 의존하지 않음) ----------
  let toastTimer = null;
  function toast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
  }

  async function copyText(text, okMsg) {
    try {
      await navigator.clipboard.writeText(text);
      toast(okMsg);
    } catch (e) {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute(EDITOR_ATTR, "1");
      ta.style.cssText = "position:fixed;left:-9999px;top:0;";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      toast(ok ? okMsg : "복사에 실패했습니다. 브라우저 권한을 확인해 주세요.");
    }
  }

  function isEditorUI(el) {
    return Boolean(el && el.closest && el.closest(`[${EDITOR_ATTR}]`));
  }

  // 화면 요소가 원본 index.html에 그대로 있는 정적 요소인지 (아니면 app.js가 그린 영역)
  function isStatic(el) {
    if (!el || !el.hasAttribute(ID_ATTR)) return false;
    if (el.closest("[data-bind]")) return false; // 값이 자동으로 채워지는 칸
    for (const id of DYNAMIC_IDS) {
      const c = document.getElementById(id);
      if (c && c.contains(el)) return false;
    }
    return true;
  }

  function cleanHtml(el) {
    const clone = el.cloneNode(true);
    const strip = (n) => {
      n.classList && n.classList.remove("ve-hover-text", "ve-hover-delete", "ve-selected-delete", "ve-editing-now");
      if (n.classList && n.classList.length === 0) n.removeAttribute("class");
      n.removeAttribute && n.removeAttribute("contenteditable");
    };
    strip(clone);
    clone.querySelectorAll("*").forEach(strip);
    return clone.innerHTML;
  }

  function getSectionName(el) {
    if (el.closest(".mobile-bottom-nav")) return "모바일 하단 메뉴";
    if (el.closest(".hero")) return "상단 히어로";
    if (el.closest("footer")) return "하단 안내";
    if (el.closest(".modal-backdrop")) return "학과 상세 팝업";
    const sec = el.closest("section[id], section");
    if (!sec) return "페이지";
    const titles = Array.from(sec.querySelectorAll("h2.section-title"));
    const own = titles.find((h) => h.closest("section") === sec) || titles[0];
    if (own) return own.textContent.trim();
    return sec.getAttribute("aria-label") || sec.id || "섹션";
  }

  function getFriendlyTagName(el) {
    if (!el) return "요소";
    if (el.matches("section")) return "전체 섹션";
    if (el.matches(".section-card, .insights-card")) return "섹션 카드";
    if (el.matches(".kpi-card")) return "요약 지표 카드";
    if (el.matches(".slot-card")) return "원서 카드";
    if (el.matches(".guide-box")) return "전략 안내 박스";
    if (el.matches(".hero-legend, aside")) return "구간 기준 박스";
    if (el.matches(".legend-item")) return "범례 항목";
    if (el.matches(".meta-chip")) return "요약 배지";
    if (el.matches(".excluded-panel, details")) return "접이식 목록";
    if (el.matches("tr")) return "표 행";
    if (el.matches("li")) return "목록 항목";
    if (el.matches("a, button")) return "버튼 / 링크";
    if (el.matches("h1, h2, h3, h4")) return "제목";
    if (el.matches("p, .section-desc, .legend-note")) return "설명 문구";
    return "영역";
  }

  function summarizeText(el) {
    const txt = (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim();
    return txt.length > 42 ? txt.slice(0, 42) + "…" : txt || getFriendlyTagName(el);
  }

  const TEXT_SELECTOR = [
    "h1", "h2", "h3", "h4", "p", "li", "th", "td", "dt", "dd", "label", "summary span", "code",
    ".section-desc", ".section-kicker", ".brand-pill > span", ".hero-nav a", ".meta-chip", ".hero-legend-title",
    ".legend-item", ".legend-note", ".footer-note > div", ".footer-tools a", ".btn", ".mob-nav-item span",
    ".kpi-label", ".kpi-sub", ".diag-stat-label", ".guide-box p", ".excluded-title", ".excluded-sub", ".excluded-note",
    ".modal-kv-label", ".modal-past-title", ".filter-label"
  ].join(", ");

  function findEditableTextTarget(rawEl) {
    if (!rawEl || isEditorUI(rawEl)) return null;
    if (rawEl.matches("input, textarea, select, option, svg, svg *")) return null;
    const match = rawEl.closest(TEXT_SELECTOR);
    if (!match || isEditorUI(match)) return null;
    return match;
  }

  const DELETE_SELECTOR = [
    ".btn", ".hero-nav a", ".meta-chip", ".legend-item", ".legend-note", ".hero-legend", ".brand-pill",
    ".kpi-card", ".slot-card", ".guide-box", ".excluded-panel", ".footer-fact", ".footer-tools a", ".mob-nav-item",
    "li", "tr", "p", "h1, h2, h3, h4", ".section-desc", ".section-card", ".insights-card", "section", "footer"
  ].join(", ");

  function findDeletableTarget(rawEl) {
    if (!rawEl || isEditorUI(rawEl)) return null;
    const match = rawEl.closest(DELETE_SELECTOR);
    if (match && !isEditorUI(match) && match !== document.body) return match;
    return null;
  }

  function findNextDeletableParent(el) {
    let cur = el && el.parentElement;
    while (cur && cur !== document.body && cur !== document.documentElement) {
      if (!isEditorUI(cur) && cur.matches(".hero-legend, .hero-meta-badges, .hero-nav, .kpi-card, .slot-card, .guide-box, .section-card, .insights-card, section, footer, aside, details, table, ul, ol")) {
        return cur;
      }
      cur = cur.parentElement;
    }
    return null;
  }

  // ---------- 2) 스타일 · 툴바 ----------
  function injectEditorStyles() {
    const style = document.createElement("style");
    style.id = "visual-editor-styles";
    style.setAttribute(EDITOR_ATTR, "1");
    style.textContent = `
      body.ve-active { padding-top: 58px !important; }
      .ve-toolbar {
        position: fixed; top: 0; left: 0; right: 0; z-index: 9999;
        background: #0b1324; color: #f8fafc; border-bottom: 2px solid #eab308;
        box-shadow: 0 8px 28px rgba(0,0,0,.28); padding: 8px 12px;
        display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px;
        font-family: 'Noto Sans KR', -apple-system, sans-serif;
      }
      .ve-toolbar-group { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
      .ve-badge { font-size: 12px; font-weight: 800; padding: 4px 9px; border-radius: 999px; background: #eab308; color: #0b1324; }
      .ve-btn {
        display: inline-flex; align-items: center; gap: 5px; padding: 7px 12px; border-radius: 9px;
        border: 1px solid rgba(255,255,255,.2); background: rgba(255,255,255,.09); color: #fff;
        font-family: inherit; font-size: 12.5px; font-weight: 700; cursor: pointer; white-space: nowrap; transition: all .16s ease;
      }
      .ve-btn:hover { background: rgba(255,255,255,.2); }
      .ve-btn:disabled { opacity: .4; cursor: not-allowed; }
      .ve-btn.active-text { background: #2563eb; border-color: #60a5fa; }
      .ve-btn.active-delete { background: #dc2626; border-color: #fca5a5; }
      .ve-btn.ve-primary { background: #0d9488; border-color: #5eead4; }
      .ve-btn.ve-save { background: #d97706; border-color: #fcd34d; }
      .ve-btn.ve-exit { background: transparent; color: #cbd5e1; }
      .ve-hover-text { outline: 2px dashed #2563eb !important; outline-offset: 2px; cursor: text !important; border-radius: 4px; }
      .ve-hover-text.ve-dynamic { outline-color: #a855f7 !important; }
      .ve-editing-now { outline: 2.5px solid #2563eb !important; outline-offset: 3px; background: rgba(37,99,235,.09) !important; border-radius: 6px; }
      .ve-hover-delete { outline: 2px dashed #ef4444 !important; outline-offset: 2px; cursor: pointer !important; }
      .ve-selected-delete { outline: 3px solid #dc2626 !important; outline-offset: 3px; box-shadow: 0 0 0 6px rgba(220,38,38,.18) !important; }
      .ve-delete-popover {
        position: fixed; z-index: 10000; background: #1e293b; color: #fff; border: 1px solid rgba(255,255,255,.2);
        border-radius: 12px; padding: 8px 10px; box-shadow: 0 12px 32px rgba(0,0,0,.38);
        display: none; align-items: center; gap: 6px; flex-wrap: wrap; font-family: 'Noto Sans KR', sans-serif; max-width: calc(100vw - 20px);
      }
      .ve-delete-popover.open { display: flex; }
      .ve-pop-label { font-size: 12px; font-weight: 800; color: #fcd34d; margin-right: 4px; }
      .ve-pop-btn { border: none; border-radius: 8px; padding: 6px 10px; font-family: inherit; font-size: 12px; font-weight: 700; cursor: pointer; white-space: nowrap; }
      .ve-pop-btn:disabled { opacity: .4; cursor: not-allowed; }
      .ve-pop-del { background: #dc2626; color: #fff; }
      .ve-pop-parent { background: #334155; color: #f8fafc; }
      .ve-pop-cancel { background: transparent; color: #cbd5e1; }
      .ve-help-banner {
        position: fixed; bottom: 14px; left: 50%; transform: translateX(-50%); z-index: 9998;
        background: rgba(11,19,36,.92); color: #e2e8f0; font-size: 12px; font-weight: 600; padding: 7px 14px;
        border-radius: 999px; box-shadow: 0 8px 24px rgba(0,0,0,.25); pointer-events: none;
        white-space: nowrap; max-width: calc(100vw - 24px); overflow: hidden; text-overflow: ellipsis;
      }
      @media (max-width: 768px) {
        body.ve-active { padding-top: 92px !important; }
        .ve-toolbar { padding: 7px 10px; gap: 6px; }
        .ve-btn { padding: 6px 9px; font-size: 11.5px; }
        .ve-help-banner { bottom: calc(74px + env(safe-area-inset-bottom, 0px)); }
      }
    `;
    document.head.appendChild(style);
  }

  function createToolbarAndPopover() {
    const bar = document.createElement("div");
    bar.id = "visual-editor-toolbar";
    bar.className = "ve-toolbar";
    bar.setAttribute(EDITOR_ATTR, "1");
    bar.innerHTML = `
      <div class="ve-toolbar-group">
        <span class="ve-badge">편집 모드</span>
        <button id="veModeTextBtn" type="button" class="ve-btn active-text">✏️ 글자 수정</button>
        <button id="veModeDelBtn" type="button" class="ve-btn">🗑️ 클릭 삭제</button>
        <button id="veUndoBtn" type="button" class="ve-btn" disabled>↩️ 되돌리기 (0)</button>
      </div>
      <div class="ve-toolbar-group">
        <button id="veCopyLogBtn" type="button" class="ve-btn ve-primary">📋 변경 내역 복사</button>
        <button id="veDownloadBtn" type="button" class="ve-btn ve-save">💾 index.html 저장</button>
        <button id="veExitBtn" type="button" class="ve-btn ve-exit">✕ 종료</button>
      </div>
    `;
    document.body.prepend(bar);

    const help = document.createElement("div");
    help.id = "visual-editor-help";
    help.className = "ve-help-banner";
    help.setAttribute(EDITOR_ATTR, "1");
    document.body.appendChild(help);

    const pop = document.createElement("div");
    pop.id = "visual-editor-popover";
    pop.className = "ve-delete-popover";
    pop.setAttribute(EDITOR_ATTR, "1");
    pop.innerHTML = `
      <span id="vePopLabel" class="ve-pop-label">선택됨</span>
      <button id="vePopDeleteBtn" type="button" class="ve-pop-btn ve-pop-del">삭제</button>
      <button id="vePopParentBtn" type="button" class="ve-pop-btn ve-pop-parent">더 넓게 선택 ↗</button>
      <button id="vePopCancelBtn" type="button" class="ve-pop-btn ve-pop-cancel">취소</button>
    `;
    document.body.appendChild(pop);

    document.getElementById("veModeTextBtn").onclick = () => setMode("text");
    document.getElementById("veModeDelBtn").onclick = () => setMode("delete");
    document.getElementById("veUndoBtn").onclick = undoLastChange;
    document.getElementById("veCopyLogBtn").onclick = copyChangeLog;
    document.getElementById("veDownloadBtn").onclick = downloadEditedHtml;
    document.getElementById("veExitBtn").onclick = exitEditorMode;
    document.getElementById("vePopDeleteBtn").onclick = confirmDeleteSelected;
    document.getElementById("vePopParentBtn").onclick = expandDeleteSelection;
    document.getElementById("vePopCancelBtn").onclick = clearDeleteSelection;
  }

  function updateToolbarCounts() {
    const undoBtn = document.getElementById("veUndoBtn");
    if (undoBtn) {
      undoBtn.disabled = changes.length === 0;
      undoBtn.textContent = `↩️ 되돌리기 (${changes.length})`;
    }
  }

  function setMode(mode) {
    finishActiveTextEdit();
    clearDeleteSelection();
    currentMode = mode;
    document.body.classList.toggle("ve-mode-text", mode === "text");
    document.body.classList.toggle("ve-mode-delete", mode === "delete");
    document.getElementById("veModeTextBtn").classList.toggle("active-text", mode === "text");
    document.getElementById("veModeDelBtn").classList.toggle("active-delete", mode === "delete");
    document.getElementById("visual-editor-help").textContent =
      mode === "text"
        ? "✏️ 글자 수정: 문구를 클릭해 바로 입력 · 보라색 점선은 자동 생성 영역(파일 저장 안 됨, 내역에만 기록)"
        : "🗑️ 클릭 삭제: 지울 버튼·박스·카드를 클릭한 뒤 「삭제」를 누르세요";
  }

  // ---------- 3) 글자 수정 ----------
  function startTextEdit(target) {
    activeTextEl = target;
    activeTextBeforeHtml = cleanHtml(target);
    target.dataset.veBeforeText = target.innerText.trim();
    target.classList.remove("ve-hover-text", "ve-dynamic");
    target.classList.add("ve-editing-now");
    target.setAttribute("contenteditable", "true");
    target.focus();
  }

  function finishActiveTextEdit() {
    if (!activeTextEl) return;
    const el = activeTextEl;
    const before = el.dataset.veBeforeText || "";
    delete el.dataset.veBeforeText;
    el.removeAttribute("contenteditable");
    el.classList.remove("ve-editing-now");
    activeTextEl = null;

    const after = el.innerText.trim();
    if (after === before) return;
    const isStat = isStatic(el);
    changes.push({
      type: "text",
      el,
      veId: isStat ? el.getAttribute(ID_ATTR) : null,
      section: getSectionName(el),
      before,
      after,
      beforeHtml: activeTextBeforeHtml,
      afterHtml: cleanHtml(el)
    });
    updateToolbarCounts();
    toast(isStat ? "글자를 수정했습니다." : "자동 생성 영역이라 파일 저장에는 빠지고 변경 내역에만 기록됩니다.");
  }

  // ---------- 4) 클릭 삭제 ----------
  function clearDeleteSelection() {
    if (selectedDeleteEl) selectedDeleteEl.classList.remove("ve-selected-delete");
    selectedDeleteEl = null;
    const pop = document.getElementById("visual-editor-popover");
    if (pop) pop.classList.remove("open");
  }

  function showDeletePopoverFor(el) {
    clearDeleteSelection();
    selectedDeleteEl = el;
    el.classList.add("ve-selected-delete");
    const pop = document.getElementById("visual-editor-popover");
    document.getElementById("vePopLabel").textContent =
      `${getFriendlyTagName(el)}${isStatic(el) ? "" : " (자동 생성)"}: "${summarizeText(el)}"`;
    document.getElementById("vePopParentBtn").disabled = !findNextDeletableParent(el);
    pop.classList.add("open");
    const rect = el.getBoundingClientRect();
    const popRect = pop.getBoundingClientRect();
    let top = rect.top - popRect.height - 10;
    if (top < 66) top = Math.min(window.innerHeight - popRect.height - 16, rect.bottom + 10);
    pop.style.top = `${Math.max(66, top)}px`;
    pop.style.left = `${Math.max(10, Math.min(rect.left, window.innerWidth - popRect.width - 10))}px`;
  }

  function expandDeleteSelection() {
    const parent = selectedDeleteEl && findNextDeletableParent(selectedDeleteEl);
    if (parent) showDeletePopoverFor(parent);
  }

  // 화면에서는 지우지 않고 숨김 처리 → app.js가 id로 찾는 요소가 사라져 오류가 나는 것을 방지
  function confirmDeleteSelected() {
    if (!selectedDeleteEl) return;
    const el = selectedDeleteEl;
    clearDeleteSelection();
    el.classList.remove("ve-hover-delete");
    const prevDisplay = el.style.getPropertyValue("display");
    const prevPriority = el.style.getPropertyPriority("display");
    el.style.setProperty("display", "none", "important");
    const isStat = isStatic(el);
    changes.push({
      type: "delete",
      el,
      prevDisplay,
      prevPriority,
      veId: isStat ? el.getAttribute(ID_ATTR) : null,
      section: getSectionName(el),
      label: getFriendlyTagName(el),
      snippet: summarizeText(el)
    });
    updateToolbarCounts();
    toast(
      isStat
        ? `${getFriendlyTagName(el)}을(를) 삭제했습니다. (되돌리기 가능)`
        : "자동 생성 영역이라 화면에서만 숨겼고, 변경 내역에만 기록됩니다."
    );
  }

  function undoLastChange() {
    finishActiveTextEdit();
    clearDeleteSelection();
    const c = changes.pop();
    if (!c) return;
    if (c.type === "text") {
      c.el.innerHTML = c.beforeHtml;
    } else {
      if (c.prevDisplay) c.el.style.setProperty("display", c.prevDisplay, c.prevPriority);
      else c.el.style.removeProperty("display");
    }
    updateToolbarCounts();
    toast("마지막 변경을 되돌렸습니다.");
  }

  // ---------- 5) 내보내기 ----------
  function copyChangeLog() {
    finishActiveTextEdit();
    if (!changes.length) {
      toast("아직 수정·삭제한 내용이 없습니다.");
      return;
    }
    const lines = ["화면 편집 모드에서 정리한 수정 요청입니다. 아래 내용대로 반영해 줘:", ""];
    changes.forEach((c, i) => {
      const tag = c.veId ? "" : " [자동 생성 영역 · data.js/app.js 수정 필요]";
      if (c.type === "delete") lines.push(`${i + 1}. [삭제] (${c.section}) ${c.label} — "${c.snippet}"${tag}`);
      else lines.push(`${i + 1}. [수정] (${c.section}) "${c.before}" → "${c.after}"${tag}`);
    });
    copyText(lines.join("\n"), `변경 내역 ${changes.length}건을 복사했습니다. 채팅에 붙여넣어 주세요.`);
  }

  function buildEditedHtml() {
    const doc = pristineDoc.cloneNode(true);
    const byId = (id) => doc.querySelector(`[${ID_ATTR}="${id}"]`);
    const removed = [];
    changes.forEach((c) => {
      if (!c.veId) return;
      const target = byId(c.veId);
      if (!target) return;
      if (c.type === "text") {
        target.innerHTML = c.afterHtml;
      } else if (target.id || target.querySelector("[id]")) {
        // app.js가 id로 찾는 요소가 들어 있으면 지우지 않고 숨김 (스크립트 오류 방지)
        target.style.setProperty("display", "none", "important");
      } else {
        removed.push(target);
      }
    });
    removed.forEach((n) => n.remove());
    doc.querySelectorAll(`[${ID_ATTR}]`).forEach((n) => n.removeAttribute(ID_ATTR));
    return "<!DOCTYPE html>\n" + doc.outerHTML + "\n";
  }

  function saveEditedHtmlFile() {
    const blob = new Blob([buildEditedHtml()], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "index.html";
    a.setAttribute(EDITOR_ATTR, "1");
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast("수정된 index.html 파일을 내려받았습니다. 프로젝트 폴더의 index.html과 바꿔 넣으세요.");
  }

  function downloadEditedHtml() {
    finishActiveTextEdit();
    clearDeleteSelection();
    if (!changes.length) {
      toast("아직 수정·삭제한 내용이 없습니다.");
      return;
    }
    const dynamicCount = changes.filter((c) => !c.veId).length;
    if (dynamicCount > 0) {
      const ok = window.confirm(
        `학과 목록·조합 카드·전략 안내 등 자동으로 그려지는 영역의 변경 ${dynamicCount}건은 index.html에 저장되지 않습니다.\n\n` +
          "「확인」을 누르면 나머지 변경으로 파일을 저장하고, 전체 변경 내역도 복사합니다. 복사된 내역을 채팅에 붙여넣어 반영을 요청해 주세요."
      );
      if (!ok) return;
      saveEditedHtmlFile();
      copyChangeLog();
      return;
    }
    saveEditedHtmlFile();
  }

  function exitEditorMode() {
    if (changes.length && !window.confirm("저장하지 않은 변경이 사라집니다. 편집 모드를 끝낼까요?")) return;
    changes.length = 0; // 이미 확인했으므로 이탈 경고 생략
    const cleanUrl = new URL(window.location.href);
    cleanUrl.searchParams.delete("edit");
    window.location.href = cleanUrl.toString();
  }

  // ---------- 6) 이벤트 ----------
  let lastHoverEl = null;
  function clearHoverHighlight() {
    if (lastHoverEl) lastHoverEl.classList.remove("ve-hover-text", "ve-hover-delete", "ve-dynamic");
    lastHoverEl = null;
  }

  function attachEvents() {
    document.addEventListener("mouseover", (e) => {
      clearHoverHighlight();
      if (isEditorUI(e.target)) return;
      if (currentMode === "text") {
        const t = findEditableTextTarget(e.target);
        if (t && t !== activeTextEl) {
          t.classList.add("ve-hover-text");
          if (!isStatic(t)) t.classList.add("ve-dynamic");
          lastHoverEl = t;
        }
      } else {
        const t = findDeletableTarget(e.target);
        if (t && t !== selectedDeleteEl) {
          t.classList.add("ve-hover-delete");
          lastHoverEl = t;
        }
      }
    });

    document.addEventListener(
      "click",
      (e) => {
        if (isEditorUI(e.target)) return;
        if (currentMode === "text") {
          const t = findEditableTextTarget(e.target);
          if (!t) {
            finishActiveTextEdit();
            return;
          }
          e.preventDefault();
          e.stopPropagation();
          if (activeTextEl === t) return;
          finishActiveTextEdit();
          startTextEdit(t);
        } else {
          const t = findDeletableTarget(e.target);
          if (!t) return;
          e.preventDefault();
          e.stopPropagation();
          showDeletePopoverFor(t);
        }
      },
      true
    );

    document.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !activeTextEl) {
        e.preventDefault();
        undoLastChange();
      } else if (e.key === "Escape") {
        finishActiveTextEdit();
        clearDeleteSelection();
      } else if (e.key === "Enter" && activeTextEl && !e.shiftKey) {
        e.preventDefault();
        finishActiveTextEdit();
      }
    });

    document.addEventListener(
      "blur",
      (e) => {
        if (activeTextEl && e.target === activeTextEl) finishActiveTextEdit();
      },
      true
    );

    window.addEventListener("beforeunload", (e) => {
      if (changes.length) {
        e.preventDefault();
        e.returnValue = "";
      }
    });
  }

  // editor.js 실행 시점에는 뒤쪽 <script>(data.js·app.js)가 아직 파싱되지 않았으므로 원본 복제본에 이어 붙인다
  function appendTrailingScripts() {
    const me = editorScriptEl || Array.from(document.scripts).find((s) => /editor\.js/.test(s.src));
    const pristineBody = pristineDoc.querySelector("body");
    if (!me || !pristineBody) return;
    let n = me.nextSibling;
    while (n) {
      pristineBody.appendChild(n.cloneNode(true));
      n = n.nextSibling;
    }
  }
  const editorScriptEl = document.currentScript;

  document.addEventListener("DOMContentLoaded", () => {
    appendTrailingScripts();
    injectEditorStyles();
    document.body.classList.add("ve-active");
    createToolbarAndPopover();
    setMode("text");
    attachEvents();
  });
})();
