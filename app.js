(() => {
  "use strict";

  const STORAGE_KEY_SAVED = "jungsi_2027_saved_combos_v5";
  const STORAGE_KEY_ACTIVE_PORTFOLIO = "jungsi_2027_active_portfolio_v1";
  const STORAGE_KEY_SCHED_EVENTS = "jungsi_2027_sched_events_v6";
  const STORAGE_KEY_SCHED_EVENTS_V5 = "jungsi_2027_sched_events_v5";
  const STORAGE_KEY_SCHED_PERIODS = "jungsi_2027_sched_periods_added_v1";
  const STORAGE_KEY_SCHED_UNIV = "jungsi_2027_sched_univ_added_v1";
  const STORAGE_KEY_UPLOADED_DATA = "jungsi_2027_uploaded_xlsb_v1";
  const STORAGE_KEY_TARGET_UNIVS = "jungsi_2027_target_univs_v1";
  const MAX_SAVED_COMBOS = 8;
  const DATE_ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
  const VALID_SCHED_CATS = ["suneung", "announce", "register", "personal"];

  // 구버전 일정 localStorage 키 자동 이관 (개인 추가 일정 유지) 및 정리
  (function cleanupLegacyStorageKeys() {
    try {
      const keysToRemove = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.includes("_suneunghu_")) keysToRemove.push(k);
      }
      keysToRemove.forEach((k) => {
        localStorage.removeItem(k);
      });

      // v5 -> v6 이관: 새 기본 정시 발표·등록 일정을 반영하면서 사용자가 직접 추가한 custom-* 일정은 유지
      const prevV5Raw = localStorage.getItem(STORAGE_KEY_SCHED_EVENTS_V5);
      if (prevV5Raw && !localStorage.getItem(STORAGE_KEY_SCHED_EVENTS)) {
        const prevEvents = JSON.parse(prevV5Raw);
        const customOnly = Array.isArray(prevEvents)
          ? prevEvents.filter((e) => e && typeof e.id === "string" && e.id.startsWith("custom-"))
          : [];
        const base = typeof SCHEDULE_DEFAULT_EVENTS !== "undefined" ? SCHEDULE_DEFAULT_EVENTS : [];
        const merged = [...base, ...customOnly];
        localStorage.setItem(STORAGE_KEY_SCHED_EVENTS, JSON.stringify(merged));
      }

      // 대학별 접수·등록 마감과 이월·경쟁률 공개 일정을 저장된 일정에 한 번만 추가
      if (!localStorage.getItem(STORAGE_KEY_SCHED_UNIV) && typeof UNIV_SCHEDULE_EVENTS !== "undefined") {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY_SCHED_EVENTS) || "null");
        if (Array.isArray(saved)) {
          const ids = new Set(saved.map((e) => e && e.id));
          const added = UNIV_SCHEDULE_EVENTS.filter((d) => !ids.has(d.id));
          if (added.length > 0) {
            localStorage.setItem(STORAGE_KEY_SCHED_EVENTS, JSON.stringify([...added, ...saved]));
          }
        }
        localStorage.setItem(STORAGE_KEY_SCHED_UNIV, "1");
      }
    } catch {
      // ignore storage access errors
    }
  })();

  const state = {
    portfolio: { "가": null, "나": null, "다": null },
    activePresetId: null,
    top5Group: "가",
    top5Mode: "margin", // margin | prob | rank
    filters: {
      group: "ALL",       // ALL | 가 | 나 | 다 | 수시이월
      univ: "ALL",        // ALL | 고려대 | 서강대 | 성균관대 | 한양대 | 중앙대 | 이화여대
      tier: "ALL",        // ALL | safe | fit | bold
      search: "",
      sort: "margin-desc"
    },
    savedCombos: loadSavedCombos(),
    modalDeptId: null
  };

  // ================= HELPERS & STORAGE VALIDATION =================
  function sanitizeSavedCombos(rawList) {
    if (!Array.isArray(rawList)) return [];
    const cleaned = [];
    for (const item of rawList) {
      if (!item || typeof item !== "object" || !item.ids || typeof item.ids !== "object") continue;
      const ids = { "가": null, "나": null, "다": null };
      let hasAny = false;
      for (const g of ["가", "나", "다"]) {
        const val = item.ids[g];
        if (typeof val === "string" && ADMISSION_BY_ID.has(val)) {
          const dept = ADMISSION_BY_ID.get(val);
          if (dept.group === g) {
            ids[g] = val;
            hasAny = true;
          }
        }
      }
      if (!hasAny) continue;
      const savedAt = typeof item.savedAt === "number" && Number.isFinite(item.savedAt) ? item.savedAt : Date.now();
      cleaned.push({ savedAt, ids });
      if (cleaned.length >= MAX_SAVED_COMBOS) break;
    }
    return cleaned;
  }

  // 데이터를 불러오기 전에는 저장된 조합을 검증할 수 없으므로 읽거나 덮어쓰지 않습니다.
  function hasDataset() {
    return ADMISSION_DATA.length > 0;
  }

  function loadSavedCombos() {
    if (!hasDataset()) return [];
    try {
      const raw = localStorage.getItem(STORAGE_KEY_SAVED);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      const cleaned = sanitizeSavedCombos(parsed);
      if (!Array.isArray(parsed) || cleaned.length !== parsed.length) {
        localStorage.setItem(STORAGE_KEY_SAVED, JSON.stringify(cleaned));
      }
      return cleaned;
    } catch {
      try {
        localStorage.removeItem(STORAGE_KEY_SAVED);
      } catch {
        // ignore
      }
      return [];
    }
  }

  function persistSavedCombos() {
    if (!hasDataset()) return;
    try {
      localStorage.setItem(STORAGE_KEY_SAVED, JSON.stringify(state.savedCombos));
    } catch {
      // ignore storage quota errors
    }
  }

  function persistActivePortfolio() {
    if (!hasDataset()) return;
    try {
      const payload = {
        ids: {
          "가": state.portfolio["가"] ? state.portfolio["가"].id : null,
          "나": state.portfolio["나"] ? state.portfolio["나"].id : null,
          "다": state.portfolio["다"] ? state.portfolio["다"].id : null
        },
        activePresetId: state.activePresetId || null
      };
      localStorage.setItem(STORAGE_KEY_ACTIVE_PORTFOLIO, JSON.stringify(payload));
    } catch {
      // ignore storage quota errors
    }
  }

  function loadActivePortfolio() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_ACTIVE_PORTFOLIO);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || !parsed.ids || typeof parsed.ids !== "object") {
        localStorage.removeItem(STORAGE_KEY_ACTIVE_PORTFOLIO);
        return null;
      }
      const portfolio = { "가": null, "나": null, "다": null };
      for (const g of ["가", "나", "다"]) {
        const val = parsed.ids[g];
        if (typeof val === "string" && ADMISSION_BY_ID.has(val)) {
          const dept = ADMISSION_BY_ID.get(val);
          if (dept.group === g) portfolio[g] = dept;
        }
      }
      const activePresetId = typeof parsed.activePresetId === "string" ? parsed.activePresetId : null;
      return { portfolio, activePresetId };
    } catch {
      try {
        localStorage.removeItem(STORAGE_KEY_ACTIVE_PORTFOLIO);
      } catch {
        // ignore
      }
      return null;
    }
  }

  function getDeptById(id) {
    return typeof id === "string" ? ADMISSION_BY_ID.get(id) || null : null;
  }

  function debounce(fn, delayMs = 150) {
    let timer = null;
    return function (...args) {
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(this, args), delayMs);
    };
  }

  function fmtSigned(val, decimals = 2, suffix = "") {
    const sign = val > 0 ? "+" : "";
    return `${sign}${val.toFixed(decimals)}${suffix}`;
  }

  function fmtInt(n) {
    return n.toLocaleString("ko-KR");
  }

  // 추정 합격확률 표기 (극단값은 99%↑ / 1%↓로 묶어 과도한 정밀도 표시를 피함)
  function probLevel(p) {
    if (typeof p !== "number") return "na";
    if (p >= 0.8) return "hi";
    if (p >= 0.5) return "mid";
    return "low";
  }

  const PROB_TOOLTIP =
    "분석표 세 지원선(적정=80%·예상=50%·소신=20%)에 표준정규분포 Φ(z)를 대응시켜 사이는 선형 보간, 바깥은 인접 구간 기울기로 연장한 참고 추정치입니다. 모집정원·실시간 경쟁률·미달·추합은 반영되지 않습니다.";

  function probChipHtml(dept, withLabel = true) {
    const lvl = probLevel(dept.passProb);
    return `<span class="prob-chip prob-${lvl} num" title="${escapeHtml(PROB_TOOLTIP)}">${withLabel ? "추정 " : ""}${fmtProb(dept.passProb)}</span>`;
  }

  // 조합 내 1곳 이상 합격 추정 (학과 간 독립 가정 → 입결이 함께 움직이면 실제보다 높게 나올 수 있음)
  function atLeastOneProb(list) {
    const probs = list.map((d) => d.passProb).filter((p) => typeof p === "number");
    if (!probs.length) return null;
    return 1 - probs.reduce((acc, p) => acc * (1 - p), 1);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  const TIER_TINY_LABEL = { safe: "적정", fit: "예상", bold: "소신" };

  function statusBadgeHtml(dept, mode = false) {
    let label;
    if (mode === "tiny") {
      label = TIER_TINY_LABEL[dept.tier] || dept.shortProbLabel;
    } else if (mode) {
      label = dept.shortProbLabel;
    } else {
      label = `${dept.probLabel} · ${dept.status}`;
    }
    const titleAttr = mode === "tiny" ? ` title="${escapeHtml(dept.probLabel)}"` : "";
    return `<span class="status-badge status-${dept.tier}"${titleAttr}>${escapeHtml(label)}</span>`;
  }

  // 공통 ViewModel 및 포맷·렌더링 헬퍼 (슬롯 / 데스크톱 표 / 모바일 카드 / 상세 모달 공유)
  function buildDeptVm(dept) {
    const canAdd = ["가", "나", "다"].includes(dept.group);
    const isSelected = canAdd && state.portfolio[dept.group] && state.portfolio[dept.group].id === dept.id;
    const boundaryBadgeHtml = dept.isBoundaryMismatch
      ? `<span class="tag-boundary" title="환산점수는 적정선 미만(예상 구간)이나 동점자 평균·0.01% 단위 테이블 보정으로 누백 차이가 양수로 표기됨 · 최종 판정은 환산점수 기준">경계보정</span>`
      : "";
    const pastWarnBadgeHtml = dept.pastStats.belowLatestPass
      ? `<span class="tag-warn-past" title="직전 25.11 수능 합격권(${dept.pastStats.latestPass.toFixed(2)}%)보다 내 전체누백(${dept.myPct.toFixed(3)}%)이 불리함">25.11↓</span>`
      : "";
    return {
      canAdd,
      isSelected,
      groupLabel: `${dept.group}${canAdd ? "군" : ""}`,
      marginClass: dept.isBoundaryMismatch ? "val-boundary" : dept.pctMargin >= 0 ? "val-pos" : "val-neg",
      diffClass: dept.scoreDiffProper >= 0 ? "val-pos" : "val-neg",
      scoreText: dept.myScore.toFixed(2),
      scoreDiffText: fmtSigned(dept.scoreDiffProper, 2),
      pctMarginText: fmtSigned(dept.pctMargin, 2, "%p"),
      pctRelShort: fmtSigned(Math.round(dept.pctMarginRel * 100), 0, "%"),
      pctRelText: `상대 ${fmtSigned(Math.round(dept.pctMarginRel * 100), 0, "%")}`,
      pctRangeText: `${dept.myPct.toFixed(2)}% → ${dept.pctProper.toFixed(2)}%`,
      rankRatioText: `${fmtInt(dept.rank)} / ${fmtInt(dept.totalApplicants)}`,
      isSpecial: dept.univType.startsWith("★"),
      boundaryBadgeHtml,
      pastWarnBadgeHtml,
      addBtnLabel: !canAdd ? "수시이월" : isSelected ? `${dept.group}군 담김 ✓` : `+ ${dept.group}군 담기`,
      gaugePct: computeCutGaugePercent(dept)
    };
  }

  function renderGroupPillHtml(dept, vm = buildDeptVm(dept)) {
    return `<span class="group-pill group-${dept.group}">${escapeHtml(vm.groupLabel)}</span>`;
  }

  function renderPortfolioBtnHtml(dept, vm = buildDeptVm(dept), extraClass = "") {
    const title = vm.canAdd ? `${dept.group}군 포트폴리오 카드에 담기` : "수시이월 모집단위는 군 확정 전입니다";
    return `
      <button
        type="button"
        class="add-btn ${extraClass} ${vm.isSelected ? "added" : ""}"
        data-add-id="${escapeHtml(dept.id)}"
        ${vm.canAdd ? "" : "disabled"}
        title="${escapeHtml(title)}"
      >${escapeHtml(vm.addBtnLabel)}</button>
    `;
  }

  function renderCutGaugeHtml(dept, showCaption = false) {
    const gaugePct = computeCutGaugePercent(dept);
    const boxStyle = showCaption
      ? `style="padding:12px 14px; background:var(--bg-subtle); border:1px solid var(--border-light); border-radius:10px;"`
      : "";
    return `
      <div class="cut-gauge" ${boxStyle} title="내 환산점수 위치 (소신선 · 예상선 · 적정선)">
        <div class="cut-gauge-labels num">
          <span>소신${showCaption ? "선" : ""} ${dept.cutBold.toFixed(2)}</span>
          <span>예상${showCaption ? "선" : ""} ${dept.cutExpected.toFixed(2)}</span>
          <span>적정${showCaption ? "선" : ""} ${dept.cutProper.toFixed(2)}</span>
        </div>
        <div class="cut-track">
          <div class="cut-marker" style="left:${gaugePct.toFixed(1)}%;"></div>
        </div>
        ${
          showCaption
            ? `<div style="font-size:11.5px; color:var(--text-muted); text-align:right; margin-top:2px;">검정 마커 = 내 환산점수 (${dept.myScore.toFixed(2)}점)</div>`
            : ""
        }
      </div>
    `;
  }

  function renderDataValidationBanner() {
    const report =
      typeof DATA_VALIDATION_REPORT === "object" && DATA_VALIDATION_REPORT
        ? DATA_VALIDATION_REPORT
        : {
            totalChecked: ADMISSION_DATA.length,
            validCount: ADMISSION_DATA.length,
            warningCount: 0,
            statusMismatchCount: 0,
            cutOrderErrorCount: 0,
            warnings: []
          };

    const banner = document.getElementById("dataValidationBanner");
    if (banner) {
      if (report.warningCount > 0) {
        const preview = report.warnings
          .slice(0, 20)
          .map((w) => `<li>${escapeHtml(w)}</li>`)
          .join("");
        const more =
          report.warnings.length > 20 ? `<li>…외 ${report.warnings.length - 20}건 더 있음</li>` : "";
        banner.innerHTML = `
          <div>
            <strong>데이터 검증 경고 (${report.warningCount}건):</strong>
            점수선 순서 오류 ${report.cutOrderErrorCount}건 · 구간 라벨 불일치 ${report.statusMismatchCount}건이 발견되었습니다. 원본 분석표와 수치를 다시 확인하세요.
          </div>
          <details>
            <summary>검증 상세 내역 보기 (${report.warnings.length}건)</summary>
            <ul>${preview}${more}</ul>
          </details>
        `;
        banner.hidden = false;
      } else {
        banner.hidden = true;
        banner.innerHTML = "";
      }
    }

    const footerEl = document.getElementById("footerValidationStatus");
    if (footerEl) {
      if (report.warningCount === 0) {
        footerEl.innerHTML = `<span class="val-pos" style="font-weight:700;">검증 통과</span> <span class="footer-sub">(${fmtInt(report.validCount)}개 모집단위 · 점수선 순서 및 환산점수 재계산 구간 100% 일치)</span>`;
      } else {
        footerEl.innerHTML = `<span class="val-neg" style="font-weight:700;">경고 ${report.warningCount}건</span> <span class="footer-sub">(점수선 오류 ${report.cutOrderErrorCount}건 · 구간 불일치 ${report.statusMismatchCount}건)</span>`;
      }
    }
  }

  function renderMetaBindings() {
    const map = {
      totalCount: fmtInt(ADMISSION_DATA.length),
      snapshotLabel: DATA_META.snapshotLabel,
      examDate: DATA_META.examDate,
      totalApplicants: fmtInt(DATA_META.totalApplicants),
      suneungTakers: fmtInt(DATA_META.suneungTakers)
    };
    document.querySelectorAll("[data-bind]").forEach((el) => {
      const key = el.dataset.bind;
      if (Object.prototype.hasOwnProperty.call(map, key)) {
        el.textContent = map[key];
      }
    });
  }

  // Computes normalized 0..100 position on the 4-band cutline track:
  // 0..33 = below 소신 (risk), 33..66 = 소신..예상 (bold), 66..85 = 예상..적정 (fit), 85..100 = above 적정 (safe)
  function computeCutGaugePercent(dept) {
    const { myScore, cutBold, cutExpected, cutProper } = dept;
    const spanBoldExp = Math.max(cutExpected - cutBold, 0.5);
    const spanExpProp = Math.max(cutProper - cutExpected, 0.5);

    if (myScore >= cutProper) {
      const extra = (myScore - cutProper) / Math.max(spanExpProp * 1.6, 2);
      return Math.min(97, 84 + Math.min(extra, 1) * 13);
    }
    if (myScore >= cutExpected) {
      const ratio = (myScore - cutExpected) / spanExpProp;
      return 64 + ratio * 20;
    }
    if (myScore >= cutBold) {
      const ratio = (myScore - cutBold) / spanBoldExp;
      return 33 + ratio * 31;
    }
    const deficit = (cutBold - myScore) / Math.max(spanBoldExp * 2.2, 5);
    return Math.max(4, 33 - Math.min(deficit, 1) * 29);
  }

  let toastTimer = null;
  function showToast(msg, options = null) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.innerHTML = "";
    const textSpan = document.createElement("span");
    textSpan.textContent = msg;
    el.appendChild(textSpan);

    const duration = options && options.duration ? options.duration : options && options.actionLabel ? 5000 : 2400;
    if (options && options.actionLabel && typeof options.onAction === "function") {
      const actionBtn = document.createElement("button");
      actionBtn.type = "button";
      actionBtn.className = "toast-action";
      actionBtn.textContent = options.actionLabel;
      actionBtn.addEventListener("click", () => {
        clearTimeout(toastTimer);
        el.classList.remove("show");
        options.onAction();
      });
      el.appendChild(actionBtn);
    }

    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), duration);
  }

  const MODAL_FOCUS_SELECTOR =
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  const modalFocusState = new WeakMap();

  function openModalFocus(modal, preferredEl = null) {
    if (!modal) return;
    const prevFocus = document.activeElement;
    const onKeyDown = (e) => {
      if (e.key !== "Tab") return;
      const focusables = Array.from(modal.querySelectorAll(MODAL_FOCUS_SELECTOR)).filter(
        (el) => el.offsetParent !== null
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    const existing = modalFocusState.get(modal);
    if (existing) modal.removeEventListener("keydown", existing.onKeyDown);
    modalFocusState.set(modal, { prevFocus, onKeyDown });
    modal.addEventListener("keydown", onKeyDown);
    requestAnimationFrame(() => {
      const target =
        preferredEl && preferredEl.offsetParent !== null
          ? preferredEl
          : modal.querySelector(MODAL_FOCUS_SELECTOR);
      target?.focus();
    });
  }

  function closeModalFocus(modal) {
    if (!modal) return;
    const saved = modalFocusState.get(modal);
    if (!saved) return;
    modal.removeEventListener("keydown", saved.onKeyDown);
    modalFocusState.delete(modal);
    if (saved.prevFocus && typeof saved.prevFocus.focus === "function" && document.contains(saved.prevFocus)) {
      saved.prevFocus.focus();
    }
  }

  let confirmResolver = null;
  function closeConfirmModal(result) {
    const modal = document.getElementById("confirmModal");
    if (!modal || !modal.classList.contains("open")) return;
    modal.classList.remove("open");
    closeModalFocus(modal);
    const resolve = confirmResolver;
    confirmResolver = null;
    if (resolve) resolve(Boolean(result));
  }

  function openConfirmModal({ title = "작업 확인", message = "", confirmLabel = "삭제" } = {}) {
    const modal = document.getElementById("confirmModal");
    if (!modal) return Promise.resolve(true);
    document.getElementById("confirmModalTitle").textContent = title;
    document.getElementById("confirmModalMessage").textContent = message;
    const okBtn = document.getElementById("confirmModalOk");
    okBtn.textContent = confirmLabel;
    modal.classList.add("open");
    openModalFocus(modal, document.getElementById("confirmModalCancel"));
    return new Promise((resolve) => {
      confirmResolver = resolve;
    });
  }
  window.JungsiConfirm = openConfirmModal;

  function makeKeyboardActivatable(el, onActivate, { asButton = true } = {}) {
    if (!el) return;
    if (!el.hasAttribute("tabindex")) el.setAttribute("tabindex", "0");
    if (asButton && !el.hasAttribute("role")) el.setAttribute("role", "button");
    el.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      if (e.target !== el && e.target.closest("button, a, input, select, textarea")) return;
      e.preventDefault();
      onActivate(e);
    });
  }

  // ================= KPI STRIP =================
  function renderKpis() {
    const counts = {
      all: ADMISSION_DATA.length,
      safe: ADMISSION_DATA.filter((d) => d.tier === "safe").length,
      fit: ADMISSION_DATA.filter((d) => d.tier === "fit").length,
      bold: ADMISSION_DATA.filter((d) => d.tier === "bold").length
    };

    const items = [
      { key: "all", label: "분석 대상 (소신↑)", val: counts.all, sub: `${DATA_META.snapshotLabel} 분석표 기준`, tierFilter: "ALL" },
      { key: "safe", label: "적정 구간 · 80%↑", val: counts.safe, sub: "분석표 적정점수 이상", tierFilter: "safe" },
      { key: "fit", label: "예상 구간 · 50~79%", val: counts.fit, sub: "분석표 예상점수 이상", tierFilter: "fit" },
      { key: "bold", label: "소신 구간 · 20~49%", val: counts.bold, sub: "분석표 소신점수 이상", tierFilter: "bold" }
    ];

    const container = document.getElementById("kpiStrip");
    container.innerHTML = items
      .map(
        (it) => `
      <button type="button" class="kpi-card" data-kpi="${it.key}" data-tier-filter="${it.tierFilter}">
        <div class="kpi-label">
          <span>${it.label}</span>
          <span style="font-size:11px; color:var(--text-muted);">클릭 필터 ↗</span>
        </div>
        <div class="kpi-value num">${it.val}<span style="font-size:14px; font-weight:600; color:var(--text-muted); margin-left:3px;">개</span></div>
        <div class="kpi-sub">${it.sub}</div>
      </button>
    `
      )
      .join("");

    container.querySelectorAll(".kpi-card").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.filters.tier = btn.dataset.tierFilter;
        renderAllExplorer();
        document.getElementById("explorer").scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });
  }

  // ================= PORTFOLIO SIMULATOR =================
  // 전략 포인트: 플랜 요약 한 줄 + 군별 카드 칩 (군 · 대학 · 학과 · 구간 · 추정확률 · 정원 · 여유폭)
  function buildPresetChipsHtml(preset) {
    return ["가", "나", "다"]
      .map((g) => {
        const d = getDeptById(preset.slotIds[g]);
        if (!d) return "";
        return `
          <li class="preset-chip tier-${d.tier}">
            <div class="preset-chip-top">
              <span class="group-pill group-${escapeHtml(g)}">${escapeHtml(g)}군</span>
              <span class="preset-chip-tier">${escapeHtml(d.shortProbLabel.replace(/\s*\(.*\)$/, ""))}</span>
              <span class="preset-chip-prob prob-text-${probLevel(d.passProb)}">${fmtProb(d.passProb)}</span>
            </div>
            <div class="preset-chip-name"><strong>${escapeHtml(d.shortUniv)}</strong> ${escapeHtml(d.major)}</div>
            <div class="preset-chip-meta num">정원 ${escapeHtml(d.quotaText)} · 등수 여유 <span class="${d.pctMarginRel >= 0 ? "val-pos" : "val-neg"}">${fmtSigned(Math.round(d.pctMarginRel * 100), 0, "%")}</span></div>
          </li>`;
      })
      .join("");
  }

  let mockScenarioPlans = [];

  function matchScenarioDept(name, group) {
    const norm = String(name || "").trim().replace(/\s+/g, " ");
    if (!norm) return null;
    const candidates = ADMISSION_DATA.filter((d) => {
      if (group && d.group !== group) return false;
      if (!["가", "나", "다"].includes(d.group)) return false;
      const shortKey = `${d.shortUniv} ${d.major}`.replace(/\s+/g, " ");
      const fullKey = `${d.univ} ${d.major}`.replace(/\s+/g, " ");
      return shortKey === norm || fullKey === norm;
    });
    if (!candidates.length) return null;
    return candidates.find((d) => !d.isGyogwa) || candidates[0];
  }

  function buildMockScenarioPresets() {
    const rawPlans =
      mockScenarioPlans.length > 0
        ? mockScenarioPlans
        : typeof window.MockApply?.getPlans === "function"
          ? window.MockApply.getPlans()
          : [];
    if (!Array.isArray(rawPlans) || !rawPlans.length || !ADMISSION_DATA.length) return [];

    return rawPlans
      .map((plan, idx) => {
        const slotIds = { 가: null, 나: null, 다: null };
        if (plan && plan.slots && typeof plan.slots === "object") {
          ["가", "나", "다"].forEach((g) => {
            const matched = matchScenarioDept(plan.slots[g], g);
            if (matched) slotIds[g] = matched.id;
          });
        } else if (plan && Array.isArray(plan.picks)) {
          plan.picks.forEach((name) => {
            const matched = matchScenarioDept(name, null);
            if (matched && !slotIds[matched.group]) slotIds[matched.group] = matched.id;
          });
        }

        const filled = ["가", "나", "다"].map((g) => (slotIds[g] ? ADMISSION_BY_ID.get(slotIds[g]) : null)).filter(Boolean);
        if (!filled.length) return null;

        const code = String(plan.label || `시나리오 ${idx + 1}`).trim();
        const title = filled.map((d) => d.shortUniv).join(" · ");
        const subtitle =
          "모의지원 엑셀 [시나리오] 시트 기준 — " +
          ["가", "나", "다"]
            .map((g) => {
              const d = slotIds[g] ? ADMISSION_BY_ID.get(slotIds[g]) : null;
              return d ? `${g}군 ${d.shortUniv} ${d.major}` : null;
            })
            .filter(Boolean)
            .join(" · ");

        return {
          id: `mock-scenario-${idx + 1}`,
          code,
          title,
          subtitle,
          slotIds
        };
      })
      .filter(Boolean);
  }

  function getActivePresets() {
    const scenarioPresets = buildMockScenarioPresets();
    if (scenarioPresets.length > 0) return scenarioPresets;

    const allDefaultsValid = PRESET_PLANS.length > 0 && PRESET_PLANS.every((p) =>
      ["가", "나", "다"].every((g) => !p.slotIds[g] || ADMISSION_BY_ID.has(p.slotIds[g]))
    );
    if (allDefaultsValid) return PRESET_PLANS;

    const pool = ADMISSION_DATA.filter((d) => !d.isGyogwa && ["가", "나", "다"].includes(d.group));
    const pickBest = (group, tiers, sorter) => {
      for (const tier of tiers) {
        const cands = pool.filter((d) => d.group === group && d.tier === tier).sort(sorter);
        if (cands.length) return cands[0].id;
      }
      const any = pool.filter((d) => d.group === group).sort(sorter);
      return any.length ? any[0].id : null;
    };
    const bySafeQuota = (a, b) => b.pctMarginRel - a.pctMarginRel || b.quota - a.quota;
    const byProbDesc = (a, b) => (b.passProb ?? -1) - (a.passProb ?? -1) || b.quota - a.quota;
    const byUpperReach = (a, b) => (b.passProb ?? -1) - (a.passProb ?? -1) || a.myPct - b.myPct;

    const built = [
      {
        id: "auto-safe",
        code: "플랜 A",
        title: "안정 중심 조합 (선택 대학 기준)",
        subtitle: "선택한 희망대학 중 군별 적정·여유 상위 일반전형 중심 조합",
        slotIds: {
          "가": pickBest("가", ["safe", "fit", "bold"], bySafeQuota),
          "나": pickBest("나", ["safe", "fit", "bold"], bySafeQuota),
          "다": pickBest("다", ["safe", "fit", "bold"], bySafeQuota)
        }
      },
      {
        id: "auto-balanced",
        code: "플랜 B",
        title: "균형 전략 조합 (안정 + 적정 도전)",
        subtitle: "나·다군 안전판 확보 후 가군 예상·소신권 공략",
        slotIds: {
          "가": pickBest("가", ["fit", "bold", "safe"], byProbDesc),
          "나": pickBest("나", ["safe", "fit", "bold"], bySafeQuota),
          "다": pickBest("다", ["safe", "fit", "bold"], byProbDesc)
        }
      },
      {
        id: "auto-reach",
        code: "플랜 C",
        title: "상향 도전 조합 (소신·예상 중심)",
        subtitle: "선택한 희망대학 중 예상·소신권 상위 후보 조합",
        slotIds: {
          "가": pickBest("가", ["bold", "fit", "safe"], byUpperReach),
          "나": pickBest("나", ["fit", "bold", "safe"], byUpperReach),
          "다": pickBest("다", ["fit", "bold", "safe"], byUpperReach)
        }
      }
    ].filter((p) => ["가", "나", "다"].some((g) => p.slotIds[g]));

    return built;
  }

  function applyPreset(presetId) {
    const activeList = getActivePresets();
    const preset = activeList.find((p) => p.id === presetId) || activeList[0];
    if (!preset) return;
    ["가", "나", "다"].forEach((g) => {
      const id = preset.slotIds[g];
      state.portfolio[g] = id ? getDeptById(id) : null;
    });
    state.activePresetId = preset.id;
    renderPortfolio();
    renderTable();
    renderTop5();
  }

  function toggleDeptInPortfolio(dept) {
    if (!["가", "나", "다"].includes(dept.group)) {
      showToast("수시이월 모집단위는 군 확정 전이므로 가·나·다군 슬롯에 담을 수 없습니다.");
      return;
    }
    const current = state.portfolio[dept.group];
    if (current && current.id === dept.id) {
      state.portfolio[dept.group] = null;
      state.activePresetId = null;
      showToast(`${dept.group}군에서 ${dept.shortUniv} ${dept.major}을(를) 비웠습니다.`);
    } else {
      state.portfolio[dept.group] = dept;
      state.activePresetId = null;
      showToast(`${dept.group}군 카드에 ${dept.shortUniv} ${dept.major}을(를) 담았습니다.`);
    }
    renderPortfolio();
    renderTable();
    renderTop5();
    if (state.modalDeptId === dept.id) {
      openDetailModal(dept.id);
    }
  }

  function renderPresetButtons() {
    const wrap = document.getElementById("presetButtons");
    const plans = getActivePresets();
    wrap.innerHTML = plans
      .map(
        (p) => `
      <button type="button" class="preset-btn ${state.activePresetId === p.id ? "active" : ""}" data-preset="${p.id}">
        <span class="preset-tag">${p.code}</span>
        <span>${escapeHtml(p.title)}</span>
      </button>
    `
      )
      .join("");

    wrap.querySelectorAll(".preset-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        applyPreset(btn.dataset.preset);
        const found = getActivePresets().find((x) => x.id === btn.dataset.preset);
        if (found) showToast(`${found.code} 포트폴리오를 불러왔습니다.`);
      });
    });

    const noteBanner = document.getElementById("presetNoteBanner");
    const activePreset = plans.find((p) => p.id === state.activePresetId);
    if (activePreset) {
      noteBanner.style.display = "";
      document.getElementById("presetNoteLabel").textContent = `${activePreset.code} 전략`;
      document.getElementById("presetNoteText").textContent = activePreset.subtitle;
      document.getElementById("presetNoteChips").innerHTML = buildPresetChipsHtml(activePreset);
    } else {
      noteBanner.style.display = "none";
    }
  }

  function renderPortfolio() {
    renderPresetButtons();

    const slotsEl = document.getElementById("portfolioSlots");
    const groups = [
      { key: "가", role: "공격·상향 추천군" },
      { key: "나", role: "핵심 안정·적정군" },
      { key: "다", role: "보험·추합 변수군" }
    ];

    slotsEl.innerHTML = groups
      .map(({ key, role }) => {
        const dept = state.portfolio[key];
        if (!dept) {
          return `
            <div class="slot-card empty">
              <span class="group-pill group-${key}" style="margin-bottom:10px;">${key}군 카드 비어 있음</span>
              <div style="font-size:14px; font-weight:700; color:var(--text-primary); margin-bottom:4px;">${role}</div>
              <p style="margin:0 0 14px; font-size:12.5px; color:var(--text-muted);">
                하단 리스트에서 ${key}군 학과를 선택해 조합을 분석해 보세요.
              </p>
              <button type="button" class="btn btn-sm" data-browse-group="${key}">${key}군 학과 탐색하기 ↓</button>
            </div>
          `;
        }

        const vm = buildDeptVm(dept);

        return `
          <div class="slot-card filled tier-${dept.tier}">
            <div class="slot-top-bar"></div>
            <div class="slot-inner">
              <div class="slot-head">
                ${renderGroupPillHtml(dept, vm)}
                <span class="badge-stack">
                  ${statusBadgeHtml(dept, true)}
                  ${probChipHtml(dept)}
                </span>
              </div>

              <div>
                <div class="slot-univ-line">
                  <span>${escapeHtml(dept.univ)}</span>
                  ${dept.isGyogwa ? `<span class="tag-gyogwa">내신 ${dept.naesin.toFixed(0)}점 반영</span>` : ""}
                  ${vm.boundaryBadgeHtml}
                  ${vm.pastWarnBadgeHtml}
                </div>
                <h3 class="slot-dept-title">${escapeHtml(dept.major)}</h3>
              </div>

              ${renderCutGaugeHtml(dept, false)}

              <div class="slot-metrics num">
                <div>
                  <div class="metric-box-label">내 점수 (판정 기준)</div>
                  <div class="metric-box-val">
                    ${vm.scoreText}
                    <span class="${vm.diffClass}" style="font-size:12px;">(${vm.scoreDiffText})</span>
                  </div>
                </div>
                <div>
                  <div class="metric-box-label">등수 여유 (상대 위치)</div>
                  <div class="metric-box-val ${vm.marginClass}" title="적정선 등수가 내 등수 대비 ${vm.pctRelShort} 위치 (${vm.pctRangeText} · ${vm.pctMarginText})">
                    ${vm.pctRelShort}
                  </div>
                </div>
                <div>
                  <div class="metric-box-label">현재 → 적정 누백</div>
                  <div class="metric-box-val" style="font-size:12.5px; font-weight:700;">
                    ${vm.pctRangeText}
                  </div>
                </div>
                <div>
                  <div class="metric-box-label">전국등수 (상대 위치)</div>
                  <div class="metric-box-val" style="font-size:12.5px; font-weight:700;">
                    ${vm.rankRatioText}
                  </div>
                </div>
              </div>

              <div class="slot-footer">
                <span>모집정원: <strong class="num" style="color:var(--text-primary);">${escapeHtml(dept.quotaText)}</strong></span>
                <div class="slot-footer-actions">
                  <button type="button" class="btn btn-sm" data-open-modal="${escapeHtml(dept.id)}">상세</button>
                  <button type="button" class="btn btn-sm" data-clear-slot="${key}">비우기</button>
                </div>
              </div>
            </div>
          </div>
        `;
      })
      .join("");

    slotsEl.querySelectorAll("[data-clear-slot]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const g = btn.dataset.clearSlot;
        state.portfolio[g] = null;
        state.activePresetId = null;
        renderPortfolio();
        renderTable();
        renderTop5();
      });
    });

    slotsEl.querySelectorAll("[data-open-modal]").forEach((btn) => {
      btn.addEventListener("click", () => openDetailModal(btn.dataset.openModal));
    });

    slotsEl.querySelectorAll("[data-browse-group]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.filters.group = btn.dataset.browseGroup;
        state.filters.univ = "ALL";
        state.filters.tier = "ALL";
        renderAllExplorer();
        document.getElementById("explorer").scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });

    renderDiagnostic();
    renderSavedCombos();
    persistActivePortfolio();
  }

  function renderDiagnostic() {
    const picked = ["가", "나", "다"].map((g) => state.portfolio[g]).filter(Boolean);
    const panel = document.getElementById("diagnosticPanel");

    if (picked.length === 0) {
      panel.innerHTML = `
        <div class="diag-head">
          <div class="diag-title"><span>포트폴리오 진단 대기 중</span></div>
        </div>
        <p class="diag-advice">상단 플랜 A·B·C를 선택하거나 아래 리스트에서 가·나·다군 학과를 담아 조합 안정성을 진단해보세요.</p>
      `;
      return;
    }

    const safeCount = picked.filter((d) => d.tier === "safe").length;
    const fitCount = picked.filter((d) => d.tier === "fit").length;
    const boldCount = picked.filter((d) => d.tier === "bold").length;
    const avgMargin = picked.reduce((acc, d) => acc + d.pctMargin, 0) / picked.length;
    const avgRelMargin = picked.reduce((acc, d) => acc + d.pctMarginRel, 0) / picked.length;
    const hasGyogwa = picked.some((d) => d.isGyogwa);
    const daPicked = picked.find((d) => d.group === "다");
    const belowLatestList = picked.filter((d) => d.pastStats.belowLatestPass);
    const smallQuotaList = picked.filter((d) => d.quota > 0 && d.quota <= 7);
    const sparsePastList = picked.filter((d) => d.pastStats.isSparsePast);
    const boundaryList = picked.filter((d) => d.isBoundaryMismatch);
    const comboProb = atLeastOneProb(picked);
    const probPicked = picked.filter((d) => typeof d.passProb === "number");
    const weakest = probPicked.length
      ? probPicked.reduce((min, d) => (d.passProb < min.passProb ? d : min), probPicked[0])
      : null;

    let verdictLabel = "";
    let verdictClass = "";
    let advice = "";

    if (safeCount >= 2) {
      verdictLabel = boldCount ? "공격-수비 구조 · 소신 상향 1장" : "초안정 · 이상적 공격-수비 구조";
      verdictClass = "verdict-strong";
      advice = boldCount
        ? `적정 구간(80%↑ 기준) 안정 카드 ${safeCount}장 위에 소신 구간(20~49% 기준) 상향 카드 ${boldCount}장을 얹은 전형적인 공격-수비 조합입니다.`
        : `적정 구간(80%↑ 기준) 안정 카드를 ${safeCount}장 확보했습니다. 남은 ${Math.max(3 - safeCount, 0)}장에서 목표 대학·선호 학과를 노리기에 가장 안정적인 구조입니다.`;
    } else if (safeCount === 1 && fitCount + boldCount >= 1) {
      verdictLabel = boldCount >= 2 ? "상향 집중형 · 적정 1장 + 소신 2장" : "균형형 · 적정 안전판 + 도전";
      verdictClass = boldCount >= 2 ? "verdict-aggressive" : "verdict-balanced";
      advice =
        boldCount >= 2
          ? `적정 구간 1장만 안전판이고 나머지 2장이 소신 구간(20~49% 기준)입니다. 적정 카드의 군이 불합격하면 대안이 좁으므로 예상 구간 카드 1장으로 교체를 검토하세요.`
          : `적정 구간(80%↑ 기준) 1장으로 안전판을 확보하고 ${fitCount ? `예상 구간 ${fitCount}장` : ""}${fitCount && boldCount ? " · " : ""}${boldCount ? `소신 구간 ${boldCount}장` : ""}을 조합한 균형 전략입니다.`;
    } else if (safeCount === 1) {
      verdictLabel = "안정 카드 확보 · 추가 조합 구성";
      verdictClass = "verdict-strong";
      advice = `적정 구간(80%↑ 기준) 1장이 배치되어 있습니다. 나머지 군에 선호 학과를 추가해 3장 균형을 완성해 보세요.`;
    } else if (fitCount === 0) {
      verdictLabel = "소신 전용 조합 · 고위험";
      verdictClass = "verdict-aggressive";
      advice = `선택한 카드가 모두 소신 구간(20~49% 기준)입니다. 전부 불합격할 가능성이 크므로 나군 또는 다군에 적정 구간 카드를 최소 1장 배치하세요.`;
    } else {
      verdictLabel = boldCount ? "예상·소신 조합 · 안전판 없음" : "예상권 집중 조합 · 안전판 보강 권장";
      verdictClass = "verdict-aggressive";
      advice = `적정 구간(80%↑) 안전판이 0장입니다(예상 ${fitCount}장${boldCount ? ` · 소신 ${boldCount}장` : ""}). 나군 또는 다군에 적정 구간 카드를 최소 1장 배치하는 것을 권장합니다.`;
    }

    // 확인할 점: { kind: warn(주의) | tip(제안) | info(참고), title, detail }
    const notes = [];
    const nameOf = (d) => escapeHtml(`${d.shortUniv} ${d.major}`);
    if (picked.length === 3 && weakest && weakest.passProb >= 0.8) {
      const weakestGroupBoldCnt = ADMISSION_DATA.filter((d) => d.group === weakest.group && d.tier === "bold").length;
      notes.push({
        kind: "tip",
        title: "상향 지원 여지",
        detail:
          `3장 모두 추정 80% 이상입니다. 가장 낮은 ${weakest.group}군 ${nameOf(weakest)}(${fmtProb(weakest.passProb)})를 상향 카드로 바꿔 볼 수 있습니다` +
          (weakestGroupBoldCnt ? ` · ${weakest.group}군 소신 구간 ${weakestGroupBoldCnt}개` : "")
      });
    }
    if (belowLatestList.length > 0) {
      notes.push({
        kind: "warn",
        title: "직전 해(25.11) 합격권보다 불리",
        detail: belowLatestList
          .map((d) => `${nameOf(d)} — 내 누백 ${d.myPct.toFixed(2)}% · 작년 합격권 ${d.pastStats.latestPass.toFixed(2)}%`)
          .join("<br>")
      });
    }
    if (smallQuotaList.length > 0) {
      notes.push({
        kind: "warn",
        title: "정원 7명 이하 소수 학과 (확률 미반영)",
        detail: `입결 변동이 큽니다: ${smallQuotaList.map((d) => `${nameOf(d)}(${d.quotaText})`).join(", ")} · 소수 정원 위험은 위 추정 확률 계산에 반영되지 않습니다.`
      });
    }
    if (sparsePastList.length > 0) {
      notes.push({
        kind: "info",
        title: "과거 입결 2년 이하",
        detail: `신설·변동 학과라 비교 근거가 적습니다: ${sparsePastList.map(nameOf).join(", ")}`
      });
    }
    if (boundaryList.length > 0) {
      notes.push({
        kind: "info",
        title: "경계보정 학과",
        detail: `${boundaryList.map(nameOf).join(", ")}는 환산점수 기준 예상 구간으로 판정됐습니다`
      });
    }
    const gyogwaPicked = picked.find((d) => d.isGyogwa);
    if (hasGyogwa) {
      notes.push({
        kind: "info",
        title: "[교과] 내신 반영",
        detail: `${gyogwaPicked.shortUniv} 실질 내신(${gyogwaPicked.naesin.toFixed(2)}점) 반영 기준을 확인하세요`
      });
    }
    if (daPicked) {
      const daDeptCnt = ADMISSION_DATA.filter((d) => d.group === "다").length;
      notes.push({
        kind: "info",
        title: "다군 변동성",
        detail: `다군은 모집단위가 적어(분석 대상 ${daDeptCnt}개) 경쟁률·충원 변동이 큽니다. 원서 마감 직전에 ${nameOf(daPicked)} 경쟁률을 점검하세요`
      });
    }
    const NOTE_ICON = { warn: "!", tip: "↑", info: "i" };
    const notesHtml = notes.length
      ? `
        <div class="diag-notes">
          <div class="diag-section-label">확인할 점 <span class="diag-count">${notes.length}</span></div>
          <ul class="diag-note-list">
            ${notes
              .map(
                (n) => `
              <li class="diag-note diag-note-${n.kind}">
                <span class="diag-note-icon" aria-hidden="true">${NOTE_ICON[n.kind]}</span>
                <div class="diag-note-text"><strong>${escapeHtml(n.title)}</strong><span>${n.detail}</span></div>
              </li>`
              )
              .join("")}
          </ul>
        </div>`
      : "";

    // 카드별 추정 합격확률 막대
    const probRowsHtml = picked
      .map((d) => {
        const lvl = probLevel(d.passProb);
        const pct = typeof d.passProb === "number" ? Math.round(Math.min(Math.max(d.passProb, 0), 1) * 100) : 0;
        return `
          <li class="diag-prob-row">
            <span class="group-pill group-${escapeHtml(d.group)}">${escapeHtml(d.group)}군</span>
            <span class="diag-prob-name">
              <strong>${escapeHtml(d.shortUniv)}</strong> ${escapeHtml(d.major)}
              <em class="diag-prob-tier tier-${d.tier}">${escapeHtml(d.shortProbLabel)}</em>
            </span>
            <span class="diag-prob-bar" aria-hidden="true"><span class="diag-prob-fill prob-fill-${lvl}" style="width:${pct}%"></span></span>
            <span class="diag-prob-val prob-text-${lvl}">${fmtProb(d.passProb)}</span>
          </li>`;
      })
      .join("");

    panel.innerHTML = `
      <div class="diag-head">
        <div class="diag-title">
          <span>실시간 조합 진단</span>
          <span class="diag-count">${picked.length}/3장</span>
        </div>
        <span class="diag-verdict-badge ${verdictClass}">${verdictLabel}</span>
      </div>
      <p class="diag-advice">${advice}</p>

      <div class="diag-stats num">
        <div class="diag-stat" title="대학별 환산점수 기준 적정(80%↑) · 예상(50~79%) · 소신(20~49%) 카드 수">
          <span class="diag-stat-label">적정 · 예상 · 소신 (판정 구간)</span>
          <span class="diag-stat-val">
            <span class="tier-num-safe">${safeCount}</span><span class="diag-dot">·</span><span class="tier-num-fit">${fitCount}</span><span class="diag-dot">·</span><span class="tier-num-bold">${boldCount}</span><span class="diag-unit">장</span>
          </span>
          <span class="diag-stat-sub">대학별 환산점수 기준</span>
        </div>
        <div class="diag-stat" title="선택한 카드 중 추정 합격확률이 가장 낮은 군을 우선 점검하세요.">
          <span class="diag-stat-label">가장 취약한 군 (최저 추정)</span>
          <span class="diag-stat-val ${weakest ? `prob-text-${probLevel(weakest.passProb)}` : ""}">
            ${weakest ? `${escapeHtml(weakest.group)}군 ${fmtProb(weakest.passProb)}` : "-"}
          </span>
          <span class="diag-stat-sub">${weakest ? `${escapeHtml(weakest.shortUniv)} ${escapeHtml(weakest.major)} · 적정 대비 ${fmtSigned(weakest.scoreDiffProper, 2)}점` : "선택 카드 없음"}</span>
        </div>
        <div class="diag-stat" title="적정누백 ÷ 내 누백 기준 평균 등수 여유 (평균 ${fmtSigned(avgMargin, 2, "%p")})">
          <span class="diag-stat-label">평균 등수 여유 (상대 위치)</span>
          <span class="diag-stat-val ${avgRelMargin >= 0 ? "val-pos" : "val-neg"}">${fmtSigned(Math.round(avgRelMargin * 100), 0, "%")}</span>
          <span class="diag-stat-sub">적정선 대비 평균 상대 위치</span>
        </div>
      </div>

      ${
        probRowsHtml
          ? `
        <div class="diag-probs">
          <div class="diag-section-label">카드별 분석 구간 및 추정 합격확률 <span class="diag-stat-sub">(표준정규 Φ(z) 참고치 · 정원/경쟁률 미반영)</span></div>
          <ul class="diag-prob-list">${probRowsHtml}</ul>
          <div class="diag-combo-aux" title="${escapeHtml(PROB_TOOLTIP)} 각 학과의 합불을 서로 독립으로 가정해 1 − Π(1 − pᵢ)로 계산한 보조 수치입니다.">
            <span>보조 참고치 · 1곳 이상 합격(독립 가정): <strong class="num prob-text-${probLevel(comboProb)}">${fmtProb(comboProb)}</strong></span>
            <span class="diag-combo-aux-note">입결은 해마다 함께 움직이므로 독립 가정 값은 실제보다 높게 나올 수 있습니다. 개별 카드의 구간과 취약 군을 우선 보세요.</span>
          </div>
        </div>`
          : ""
      }
      ${notesHtml}
    `;
  }

  function renderSavedCombos() {
    const wrap = document.getElementById("savedCombosWrap");
    const list = document.getElementById("savedCombosList");
    const titleEl = document.getElementById("savedCombosTitle");
    if (state.savedCombos.length === 0) {
      wrap.style.display = "none";
      return;
    }
    wrap.style.display = "block";
    if (titleEl) {
      titleEl.textContent = `저장된 나만의 원서 조합 (${state.savedCombos.length}/${MAX_SAVED_COMBOS} · 클릭하여 불러오기)`;
    }
    list.innerHTML = state.savedCombos
      .map((combo, idx) => {
        const labels = ["가", "나", "다"]
          .map((g) => {
            const d = getDeptById(combo.ids[g]);
            return d ? `${g}:${d.shortUniv} ${d.major}` : `${g}:미선택`;
          })
          .join(" | ");
        return `
          <div class="saved-chip" data-load-saved="${idx}">
            <span><strong>#${idx + 1}</strong> ${escapeHtml(labels)}</span>
            <button type="button" class="saved-chip-del" data-del-saved="${idx}" title="삭제">×</button>
          </div>
        `;
      })
      .join("");

    list.querySelectorAll("[data-load-saved]").forEach((el) => {
      el.addEventListener("click", (e) => {
        if (e.target.closest("[data-del-saved]")) return;
        const combo = state.savedCombos[Number(el.dataset.loadSaved)];
        if (!combo) return;
        ["가", "나", "다"].forEach((g) => {
          state.portfolio[g] = getDeptById(combo.ids[g]);
        });
        state.activePresetId = null;
        renderPortfolio();
        renderTable();
        renderTop5();
        showToast("저장된 원서 조합을 불러왔습니다.");
      });
    });

    list.querySelectorAll("[data-del-saved]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        state.savedCombos.splice(Number(btn.dataset.delSaved), 1);
        persistSavedCombos();
        renderSavedCombos();
        showToast("저장된 조합을 삭제했습니다.");
      });
    });
  }

  // ================= INSIGHTS: TOP 5 & UNIV BARS =================
  function renderTop5() {
    const group = state.top5Group;
    const mode = state.top5Mode;
    const isRankMode = mode === "rank";
    const isProbMode = mode === "prob";

    const titleEl = document.getElementById("top5Title");
    if (titleEl) {
      if (isRankMode) {
        titleEl.textContent = "군별 반영비율 유리 최상위 Top 5";
      } else if (isProbMode) {
        titleEl.textContent = "군별 추정 합격확률 최상위 Top 5";
      } else {
        titleEl.textContent = "군별 적정선 여유폭 최상위 Top 5";
      }
    }

    const sorters = {
      rank: (a, b) => a.myPct - b.myPct || a.rank - b.rank || b.pctMargin - a.pctMargin,
      prob: (a, b) => (b.passProb ?? -1) - (a.passProb ?? -1) || b.pctMargin - a.pctMargin,
      margin: (a, b) => a.tierRank - b.tierRank || b.pctMarginRel - a.pctMarginRel
    };
    const rows = ADMISSION_DATA.filter((d) => d.group === group && d.tier !== "excluded")
      .sort(sorters[mode] || sorters.margin)
      .slice(0, 5);

    const listEl = document.getElementById("top5List");
    listEl.innerHTML = rows
      .map((d, idx) => {
        const vm = buildDeptVm(d);
        const isAdded = vm.isSelected;
        const rightPrimary = isRankMode
          ? `전국 ${fmtInt(d.rank)}등`
          : isProbMode
            ? `추정 ${fmtProb(d.passProb)}`
            : vm.pctRelShort;
        const rightSecondary = isRankMode
          ? `상위 ${d.myPct.toFixed(3)}%`
          : isProbMode
            ? `적정 대비 ${fmtSigned(d.scoreDiffProper, 2)}점`
            : `${d.myPct.toFixed(2)}% → ${d.pctProper.toFixed(2)}%`;
        const rightClass = isRankMode ? "val-pos" : isProbMode ? `prob-text-${probLevel(d.passProb)}` : vm.marginClass;
        const subText = isRankMode
          ? `${d.shortProbLabel} · 추정 ${fmtProb(d.passProb)} · 정원 ${escapeHtml(d.quotaText)}`
          : isProbMode
            ? `${d.shortProbLabel} · 정원 ${escapeHtml(d.quotaText)} · 등수 여유 ${vm.pctRelShort}`
            : `${d.shortProbLabel} · 추정 ${fmtProb(d.passProb)} · 정원 ${escapeHtml(d.quotaText)} · 내 점수 ${d.myScore.toFixed(2)} (${fmtSigned(d.scoreDiffProper, 2)})`;

        return `
          <div class="top5-item">
            <span class="rank-badge ${idx === 0 ? "top1" : ""} num">${idx + 1}</span>
            <div class="top5-main">
              <div class="top5-name">${escapeHtml(d.shortUniv)} ${escapeHtml(d.major)} ${vm.boundaryBadgeHtml}</div>
              <div class="top5-sub num">${subText}</div>
            </div>
            <div class="top5-margin num">
              <div class="top5-margin-val ${rightClass}">${rightPrimary}</div>
              <div class="top5-margin-pct">${rightSecondary}</div>
            </div>
            <button type="button" class="add-btn ${isAdded ? "added" : ""}" data-top5-add="${d.id}">
              ${isAdded ? "담김 ✓" : `+ ${d.group}군`}
            </button>
          </div>
        `;
      })
      .join("");

    listEl.querySelectorAll("[data-top5-add]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const dept = getDeptById(btn.dataset.top5Add);
        if (dept) toggleDeptInPortfolio(dept);
      });
    });
  }

  function renderUnivBars() {
    const titleEl = document.getElementById("univDistTitle");
    if (titleEl) {
      titleEl.textContent = `${UNIVERSITY_ORDER.length}개 대학별 분석 구간 분포`;
    }
    const wrap = document.getElementById("univBars");
    wrap.innerHTML = UNIVERSITY_ORDER.map((u) => {
      const list = ADMISSION_DATA.filter((d) => d.shortUniv === u);
      const total = list.length;
      const cSafe = list.filter((d) => d.tier === "safe").length;
      const cFit = list.filter((d) => d.tier === "fit").length;
      const cBold = list.filter((d) => d.tier === "bold").length;

      const p = (n) => (total ? ((n / total) * 100).toFixed(2) : "0");

      return `
        <div class="univ-bar-row" data-filter-univ="${u}" title="${u} 모집단위만 보기">
          <div class="univ-bar-head">
            <span class="univ-bar-name">${u} <span class="num" style="font-weight:600; color:var(--text-muted); font-size:12px;">(${total}개)</span></span>
            <div class="univ-bar-counts num">
              <span style="color:#14532d; font-weight:700;">80%↑ ${cSafe}</span>
              <span style="color:#047857; font-weight:600;">50~79% ${cFit}</span>
              <span style="color:#a16207; font-weight:600;">20~49% ${cBold}</span>
            </div>
          </div>
          <div class="stacked-track">
            ${cSafe ? `<div class="seg-safe" style="width:${p(cSafe)}%"></div>` : ""}
            ${cFit ? `<div class="seg-fit" style="width:${p(cFit)}%"></div>` : ""}
            ${cBold ? `<div class="seg-bold" style="width:${p(cBold)}%"></div>` : ""}
          </div>
        </div>
      `;
    }).join("");

    wrap.querySelectorAll("[data-filter-univ]").forEach((row) => {
      const activate = () => {
        state.filters.univ = row.dataset.filterUniv;
        state.filters.group = "ALL";
        state.filters.tier = "ALL";
        renderAllExplorer();
        document.getElementById("explorer").scrollIntoView({ behavior: "smooth", block: "start" });
      };
      row.addEventListener("click", activate);
      makeKeyboardActivatable(row, activate);
    });

    const hintEl = document.getElementById("univBarHint");
    if (hintEl) {
      const carryCnt = ADMISSION_DATA.filter((d) => d.group === "수시이월").length;
      hintEl.textContent = `※ 분석 대상 ${fmtInt(ADMISSION_DATA.length)}개 모집단위 기준 (수시이월 ${carryCnt}개 포함 · ${DATA_META.snapshotLabel} 분석표)`;
    }
  }

  // ================= DYNAMIC STRATEGY GUIDE =================
  function renderStrategyGuide() {
    const guideGrid = document.getElementById("strategyGuideGrid");
    const checkList = document.getElementById("strategyCheckpointList");
    if (!guideGrid || !checkList) return;

    // 군별 핵심 지원 전략에서는 [교과] 전형 학과 제외 (프리셋과 동일 기준)
    const strategyPool = ADMISSION_DATA.filter((d) => !d.isGyogwa);
    const gyogwaExcludedCnt = ADMISSION_DATA.length - strategyPool.length;
    const descEl = document.getElementById("strategyDesc");
    if (descEl) {
      descEl.innerHTML =
        `일반전형 <strong class="num">${fmtInt(strategyPool.length)}</strong>개 모집단위` +
        (gyogwaExcludedCnt > 0 ? ` (<code>[교과]</code> 전형 ${fmtInt(gyogwaExcludedCnt)}개 제외)` : "") +
        `를 바탕으로 실시간 집계된 가·나·다군 운용 가이드입니다.`;
    }

    const byGroup = (g) => strategyPool.filter((d) => d.group === g);
    const fmtTopSample = (list, limit = 3) =>
      list
        .slice()
        .sort((a, b) => b.quota - a.quota || b.pctMargin - a.pctMargin)
        .slice(0, limit)
        .map((d) => `${d.shortUniv} ${d.major}(${d.quotaText})`)
        .join(", ");

    const gaList = byGroup("가");
    const naList = byGroup("나");
    const daList = byGroup("다");
    const carryList = byGroup("수시이월");

    const byTier = (list, tier) => list.filter((d) => d.tier === tier);
    const byQuota = (list, limit = 3) =>
      list.slice().sort((x, y) => y.quota - x.quota || y.pctMargin - x.pctMargin).slice(0, limit);
    // 소신 구간은 추정 합격확률이 높은(=예상선에 가까운) 순으로 상향 후보 제시
    const boldCandidates = (list, limit = 3) =>
      byTier(list, "bold")
        .sort((x, y) => (y.passProb ?? 0) - (x.passProb ?? 0) || y.quota - x.quota)
        .slice(0, limit);

    // 구간 구성 막대 + 범례
    const tierMixHtml = (list) => {
      const total = list.length || 1;
      const seg = (tier, label) => {
        const n = byTier(list, tier).length;
        return { tier, label, n, pct: (n / total) * 100 };
      };
      const segs = [seg("safe", "적정"), seg("fit", "예상"), seg("bold", "소신")];
      return `
        <div class="guide-mix">
          <div class="guide-mix-bar" role="img" aria-label="${segs.map((x) => `${x.label} ${x.n}개`).join(", ")}">
            ${segs.filter((x) => x.n > 0).map((x) => `<span class="seg-${x.tier}" style="width:${x.pct.toFixed(2)}%"></span>`).join("")}
          </div>
          <div class="guide-mix-legend num">
            ${segs.map((x) => `<span><i class="swatch ${x.tier}"></i>${x.label} <strong>${x.n}</strong></span>`).join("")}
          </div>
        </div>`;
    };

    // 학과 한 줄 (클릭하면 상세 팝업)
    const deptRow = (d, right) => `
      <li>
        <button type="button" class="guide-dept" data-open-modal="${escapeHtml(d.id)}" title="${escapeHtml(`${d.shortUniv} ${d.major} 상세 보기`)}">
          <span class="guide-dept-name"><strong>${escapeHtml(d.shortUniv)}</strong> ${escapeHtml(d.major.replace(/\[교과\]$/, ""))}${d.isGyogwa ? ' <em class="guide-tag">교과</em>' : ""}</span>
          <span class="guide-dept-right num">${right}</span>
        </button>
      </li>`;
    const quotaRight = (d) => `<span class="guide-tier-dot tier-${d.tier}" title="${escapeHtml(d.shortProbLabel)}"></span>${escapeHtml(d.quotaText)}`;
    const probRight = (d) => `<span class="prob-text-${probLevel(d.passProb)}">추정 ${fmtProb(d.passProb)}</span>`;
    const listBlock = (title, hint, depts, rightFn) =>
      depts.length
        ? `
        <div class="guide-list">
          <div class="guide-list-title">${title}${hint ? ` <span>${hint}</span>` : ""}</div>
          <ul>${depts.map((d) => deptRow(d, rightFn(d))).join("")}</ul>
        </div>`
        : "";

    const naSafe = byTier(naList, "safe");
    const daSafe = byTier(daList, "safe");
    const daFit = byTier(daList, "fit");
    // 나군에서 모집단위가 가장 많은 대학 (데이터 기준 자동 산출)
    const naUnivCounts = naList.reduce((acc, d) => ((acc[d.shortUniv] = (acc[d.shortUniv] || 0) + 1), acc), {});
    const [naTopUniv, naTopUnivCnt] = Object.entries(naUnivCounts).sort((x, y) => y[1] - x[1])[0] || [null, 0];

    const boxes = [
      {
        g: "가",
        title: "공격·상향 카드 활용",
        list: gaList,
        key: "나·다군에 적정 구간 안전판을 둔 뒤, 가군은 상향 카드로 쓰기 좋습니다.",
        blocks: [
          listBlock("대형 모집단위", "적정·예상권 · 정원 많은 순", byQuota(byTier(gaList, "safe").concat(byTier(gaList, "fit"))), quotaRight),
          listBlock("소신 상향 후보", "예상선에 가까운 순", boldCandidates(gaList), probRight)
        ]
      },
      {
        g: "나",
        title: "핵심 안정 마지노선",
        list: naList,
        key: `적정 구간이 가장 많이 몰린 안정 확보의 중심축입니다${naTopUniv ? ` (${escapeHtml(naTopUniv)} ${naTopUnivCnt}개 모집단위 최다)` : ""}.`,
        blocks: [
          listBlock("대표 대형 적정 학과", "정원 많은 순", byQuota(naSafe), quotaRight),
          listBlock("소신 후보", "가·다군이 안정적일 때", boldCandidates(naList), probRight)
        ]
      },
      {
        g: "다",
        title: "추합 변수 & 든든한 보험",
        list: daList,
        key: daSafe.length
          ? `적정 구간 ${daSafe.length}개로 보험을 확보하고, 예상 구간으로 나군 안정 카드와 균형을 맞추세요.`
          : "다군에는 적정 구간 학과가 없어 예상 구간 위주로 조합해야 합니다.",
        blocks: [
          listBlock("적정 구간 (보험)", "", byQuota(daSafe, 4), quotaRight),
          listBlock("예상 구간", "정원 많은 순", byQuota(daFit), quotaRight),
          listBlock("소신 후보", "", boldCandidates(daList), probRight)
        ]
      }
    ];

    guideGrid.innerHTML = boxes
      .map(
        (bx) => `
      <div class="guide-box">
        <div class="guide-head">
          <h4><span class="group-pill group-${bx.g}">${bx.g}군</span> ${escapeHtml(bx.title)}</h4>
          <span class="guide-total num">${bx.list.length}개</span>
        </div>
        ${tierMixHtml(bx.list)}
        <p class="guide-key">${bx.key}</p>
        ${bx.blocks.join("")}
      </div>`
      )
      .join("");
    guideGrid.querySelectorAll("[data-open-modal]").forEach((btn) => {
      btn.addEventListener("click", () => openDetailModal(btn.dataset.openModal));
    });

    const smallQuotaList = strategyPool.filter((d) => d.group !== "수시이월" && d.quota > 0 && d.quota <= 7);
    const openMajorList = strategyPool.filter((d) => /통합선발|자유전공|인터칼리지/.test(d.major));

    checkList.innerHTML = `
      <div class="checkpoint-item">
        <strong>1. 소수 정원(${smallQuotaList.length}개) &amp; 5개년 입결 변동성 확인</strong>
        <span>정원 7명 이하 소수 학과(${escapeHtml(smallQuotaList.slice(0, 3).map((d) => `${d.shortUniv} ${d.major} ${d.quotaText}`).join(", "))} 등)는 입결 등락 폭이 크므로 상세 모달의 최근 5개년 누백 추이를 반드시 확인하세요.</span>
      </div>
      <div class="checkpoint-item">
        <strong>2. 전공자율선택제(${openMajorList.length}개) 활용</strong>
        <span>${escapeHtml(openMajorList.slice(0, 4).map((d) => `${d.shortUniv} ${d.major}(${d.group}군 ${d.quotaText})`).join(", "))} 등은 모집 규모가 크고 전공 선택 유연성이 높습니다.</span>
      </div>
      <div class="checkpoint-item">
        <strong>3. 수시 이월(${carryList.length}개) 확정 후 최종 정원 재점검</strong>
        <span>${escapeHtml(carryList.map((d) => `${d.shortUniv} ${d.major}`).join(", "))} 등 <code>수시이월</code> 표기 ${carryList.length}개 학과와 전체 최종 정원은 수시 이월 발표 직후 재확인하세요.</span>
      </div>
      <div class="checkpoint-item">
        <strong>4. 정적 분석표 한계 · 마감 직전 실시간 변수 점검</strong>
        <span>현재 지원선은 <code>${escapeHtml(DATA_META.snapshotLabel)}</code> 기준 사전 산출 예측치(미달 없음 가정)입니다. 원서 마감 직전 실시간 경쟁률 쏠림(폭발/빵꾸)과 대학별 최종 탐구 변환표준점수 변경 여부를 반드시 함께 확인하세요.</span>
      </div>
    `;
  }

  // ================= EXPLORER FILTERS & TABLE =================
  function renderFilterControls() {
    // 1. Group tabs with exact counts
    const groups = [
      { key: "ALL", label: "전체" },
      { key: "가", label: "가군" },
      { key: "나", label: "나군" },
      { key: "다", label: "다군" },
      { key: "수시이월", label: "수시이월" }
    ];

    const groupTabsEl = document.getElementById("groupTabs");
    groupTabsEl.innerHTML = groups
      .map((g) => {
        const cnt = g.key === "ALL" ? ADMISSION_DATA.length : ADMISSION_DATA.filter((d) => d.group === g.key).length;
        const isActive = state.filters.group === g.key;
        return `
          <button type="button" class="group-tab ${isActive ? "active" : ""}" role="tab" aria-selected="${isActive ? "true" : "false"}" data-group-tab="${g.key}">
            ${g.label}<span class="tab-count num">${cnt}</span>
          </button>
        `;
      })
      .join("");

    groupTabsEl.querySelectorAll("[data-group-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.filters.group = btn.dataset.groupTab;
        renderAllExplorer();
      });
    });

    // 2. University chips
    const univChipsEl = document.getElementById("univFilterChips");
    const univOptions = ["ALL", ...UNIVERSITY_ORDER];
    univChipsEl.innerHTML =
      `<span class="chip-group-label">대학</span>` +
      univOptions
        .map(
          (u) => `
        <button type="button" class="filter-chip ${state.filters.univ === u ? "active" : ""}" data-univ-chip="${u}">
          ${u === "ALL" ? "전체" : u}
        </button>
      `
        )
        .join("");

    univChipsEl.querySelectorAll("[data-univ-chip]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.filters.univ = btn.dataset.univChip;
        renderAllExplorer();
      });
    });

    // 3. Status tier chips
    const tierOptions = [
      { key: "ALL", label: "전체", title: "전체 분석 구간" },
      { key: "safe", label: "적정", title: "적정 구간 (80%↑ 기준)" },
      { key: "fit", label: "예상", title: "예상 구간 (50~79% 기준)" },
      { key: "bold", label: "소신", title: "소신 구간 (20~49% 기준)" }
    ];
    const statusChipsEl = document.getElementById("statusFilterChips");
    statusChipsEl.innerHTML =
      `<span class="chip-group-label">분석 구간</span>` +
      tierOptions
        .map(
          (t) => `
        <button type="button" class="filter-chip ${state.filters.tier === t.key ? "active" : ""}" data-tier-chip="${t.key}" title="${escapeHtml(t.title)}">
          ${t.label}
        </button>
      `
        )
        .join("");

    statusChipsEl.querySelectorAll("[data-tier-chip]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.filters.tier = btn.dataset.tierChip;
        renderAllExplorer();
      });
    });

    const activeExtraCount = (state.filters.univ !== "ALL" ? 1 : 0) + (state.filters.tier !== "ALL" ? 1 : 0);
    const activeBadge = document.getElementById("activeFilterBadge");
    if (activeBadge) {
      activeBadge.hidden = activeExtraCount === 0;
      activeBadge.textContent = activeExtraCount > 0 ? `${activeExtraCount}개 적용` : "";
    }
  }

  function getFilteredRows() {
    const { group, univ, tier, search, sort } = state.filters;
    const q = search.trim().toLowerCase();

    let rows = ADMISSION_DATA.filter((d) => {
      if (group !== "ALL" && d.group !== group) return false;
      if (univ !== "ALL" && d.shortUniv !== univ) return false;
      if (tier !== "ALL" && d.tier !== tier) return false;
      if (q) {
        const hay = `${d.univ} ${d.shortUniv} ${d.major} ${d.univType} ${d.status} ${d.group}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    rows = rows.slice().sort((a, b) => {
      switch (sort) {
        case "prob-desc":
          return (b.passProb ?? -1) - (a.passProb ?? -1) || b.pctMargin - a.pctMargin;
        case "margin-desc":
          return b.pctMarginRel - a.pctMarginRel || a.tierRank - b.tierRank;
        case "normalized-desc":
          return b.normalizedCutPos - a.normalizedCutPos || b.pctMargin - a.pctMargin;
        case "tier-asc":
          return a.tierRank - b.tierRank || b.pctMargin - a.pctMargin;
        case "quota-desc":
          return b.quota - a.quota || b.pctMargin - a.pctMargin;
        case "diff-desc":
          return b.scoreDiffProper - a.scoreDiffProper;
        case "mypct-asc":
          return a.myPct - b.myPct || a.rank - b.rank;
        case "name-asc":
          return a.univ.localeCompare(b.univ, "ko") || a.major.localeCompare(b.major, "ko");
        default:
          return 0;
      }
    });

    return rows;
  }

  function renderTable() {
    const rows = getFilteredRows();
    const tbody = document.getElementById("deptTableBody");
    const mobileList = document.getElementById("mobileDeptList");

    const safeCnt = rows.filter((r) => r.tier === "safe").length;
    const fitCnt = rows.filter((r) => r.tier === "fit").length;
    const boldCnt = rows.filter((r) => r.tier === "bold").length;
    document.getElementById("tableCountInfo").innerHTML =
      `표시 중: <strong class="num">${rows.length}</strong>개 모집단위 ` +
      `(적정 <strong class="num" style="color:#14532d;">${safeCnt}</strong> · 예상 <strong class="num" style="color:#047857;">${fitCnt}</strong> · 소신 <strong class="num" style="color:#a16207;">${boldCnt}</strong>)`;

    if (rows.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="8" class="empty-state">
            <div>조건에 맞는 모집단위가 없습니다. 검색어나 필터를 초기화해 보세요.</div>
            <button type="button" class="btn btn-sm btn-primary empty-state-cta" data-empty-reset>필터 초기화</button>
          </td>
        </tr>
      `;
      if (mobileList) {
        mobileList.innerHTML = `
          <div class="empty-state">
            <div>조건에 맞는 모집단위가 없습니다.<br />검색어나 필터를 초기화해 보세요.</div>
            <button type="button" class="btn btn-sm btn-primary empty-state-cta" data-empty-reset>필터 초기화</button>
          </div>
        `;
      }
      document.querySelectorAll("[data-empty-reset]").forEach((btn) => {
        btn.addEventListener("click", () => document.getElementById("btnResetFilters")?.click());
      });
      return;
    }

    const rowVms = rows.map((d) => ({ d, vm: buildDeptVm(d) }));

    tbody.innerHTML = rowVms
      .map(
        ({ d, vm }) => `
          <tr class="${vm.isSelected ? "is-selected" : ""}" data-row-id="${escapeHtml(d.id)}">
            <td class="center">${renderGroupPillHtml(d, vm)}</td>
            <td>
              <div class="cell-dept">
                <div class="cell-univ">
                  <span>${escapeHtml(d.univ)}</span>
                  ${vm.isSpecial ? `<span class="tag-special">${escapeHtml(d.univType)}</span>` : ""}
                </div>
                <div class="cell-major">
                  <span>${escapeHtml(d.major)}</span>
                  ${d.isGyogwa ? `<span class="tag-gyogwa">교과(내신 ${d.naesin.toFixed(0)})</span>` : ""}
                  ${vm.boundaryBadgeHtml}
                  ${vm.pastWarnBadgeHtml}
                  <span class="row-detail-hint" aria-hidden="true">›</span>
                </div>
              </div>
            </td>
            <td>
              <div class="status-cell">
                ${statusBadgeHtml(d, "tiny")}
                ${probChipHtml(d)}
              </div>
            </td>
            <td class="right num">
              <div class="score-main">${vm.scoreText}</div>
              <div class="score-sub">
                적정 대비 <span class="${vm.diffClass}" style="font-weight:700;">${vm.scoreDiffText}</span>
              </div>
            </td>
            <td class="right num cutline-cell">
              <span class="cutline-proper">${d.cutProper.toFixed(2)}</span> /
              <span class="cutline-exp">${d.cutExpected.toFixed(2)}</span> /
              <span class="cutline-bold">${d.cutBold.toFixed(2)}</span>
              <div class="score-sub">적정누백 ${d.pctProper.toFixed(2)}% · 예상 ${d.pctExpected.toFixed(2)}%</div>
            </td>
            <td class="right num">
              <div class="margin-val ${vm.marginClass}" title="적정선 등수가 내 등수 대비 ${vm.pctRelShort} 위치 (${vm.pctRangeText} · ${vm.pctMarginText})">${vm.pctRelShort}</div>
              <div class="margin-sub">내 누백 ${d.myPct.toFixed(2)}%</div>
            </td>
            <td class="right num quota-cell">
              <div><span class="quota-real">정원 ${escapeHtml(d.quotaText)}</span></div>
              <div class="rank-sub">${vm.rankRatioText}</div>
            </td>
            <td class="center">${renderPortfolioBtnHtml(d, vm)}</td>
          </tr>
        `
      )
      .join("");

    if (mobileList) {
      mobileList.innerHTML = rowVms
        .map(
          ({ d, vm }) => `
            <article class="dept-mobile-card tier-${d.tier} ${vm.isSelected ? "is-selected" : ""}" data-row-id="${escapeHtml(d.id)}">
              <div class="mob-card-top">
                <div class="mob-card-badges">
                  ${renderGroupPillHtml(d, vm)}
                  <span class="mob-card-univ">${escapeHtml(d.shortUniv)}</span>
                  ${vm.isSpecial ? `<span class="tag-special">${escapeHtml(d.univType)}</span>` : ""}
                </div>
                <span class="badge-stack">
                  ${statusBadgeHtml(d, "tiny")}
                  ${probChipHtml(d)}
                </span>
              </div>

              <div class="mob-card-title-row">
                <h3 class="mob-card-major">${escapeHtml(d.major)}</h3>
                ${d.isGyogwa ? `<span class="tag-gyogwa">교과(${d.naesin.toFixed(0)})</span>` : ""}
                ${vm.boundaryBadgeHtml}
                ${vm.pastWarnBadgeHtml}
              </div>

              <div class="mob-card-metrics num">
                <div class="mob-metric">
                  <span class="mob-metric-label">내 점수 (판정 기준)</span>
                  <span class="mob-metric-val">
                    ${vm.scoreText}
                    <small class="${vm.diffClass}">${vm.scoreDiffText}</small>
                  </span>
                </div>
                <div class="mob-metric">
                  <span class="mob-metric-label">등수 여유 (상대)</span>
                  <span class="mob-metric-val ${vm.marginClass}">${vm.pctRelShort}</span>
                </div>
                <div class="mob-metric">
                  <span class="mob-metric-label">적정 / 예상선</span>
                  <span class="mob-metric-val">${d.cutProper.toFixed(1)} <small style="color:var(--text-muted);">/ ${d.cutExpected.toFixed(1)}</small></span>
                </div>
              </div>

              <div class="mob-card-foot">
                <span class="mob-card-rank num"><strong>정원 ${escapeHtml(d.quotaText)}</strong> · ${fmtInt(d.rank)}등 · 내 누백 ${d.myPct.toFixed(2)}%</span>
                ${renderPortfolioBtnHtml(d, vm, "mob-add-btn")}
              </div>
            </article>
          `
        )
        .join("");

      mobileList.querySelectorAll("[data-add-id]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          const dept = getDeptById(btn.dataset.addId);
          if (dept) toggleDeptInPortfolio(dept);
        });
      });

      mobileList.querySelectorAll(".dept-mobile-card[data-row-id]").forEach((card) => {
        const open = () => openDetailModal(card.dataset.rowId);
        card.addEventListener("click", open);
        makeKeyboardActivatable(card, open);
      });
    }

    tbody.querySelectorAll("[data-add-id]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const dept = getDeptById(btn.dataset.addId);
        if (dept) toggleDeptInPortfolio(dept);
      });
    });

    tbody.querySelectorAll("tr[data-row-id]").forEach((tr) => {
      const open = () => openDetailModal(tr.dataset.rowId);
      tr.addEventListener("click", open);
      makeKeyboardActivatable(tr, open, { asButton: false });
    });
  }

  // ================= EXCLUDED (소신 미만 · 결격) REFERENCE =================
  function renderExcluded() {
    const panel = document.getElementById("excludedPanel");
    const body = document.getElementById("excludedBody");
    if (!panel || !body) return;
    if (typeof EXCLUDED_DATA === "undefined" || EXCLUDED_DATA.length === 0) {
      panel.hidden = true;
      body.innerHTML = "";
      return;
    }
    panel.hidden = false;
    document.getElementById("excludedCount").textContent = `${EXCLUDED_DATA.length}개`;
    const reasonOf = (d) => (d.status.startsWith("제외") ? d.status.replace(/^제외\(|\)$/g, "") : "소신점수 미만");
    body.innerHTML = `
      <div class="excluded-scroll">
        <table class="data-table excluded-table num">
          <thead>
            <tr>
              <th>모집군</th>
              <th>대학 · 모집단위</th>
              <th>제외 사유</th>
              <th class="right">내 환산점수</th>
              <th class="right">소신선 (부족)</th>
              <th class="right">추정 합격확률</th>
            </tr>
          </thead>
          <tbody>
            ${EXCLUDED_DATA.map(
              (d) => `
              <tr>
                <td><span class="group-pill group-${escapeHtml(d.group)}">${escapeHtml(d.group === "수시이월" ? "이월" : d.group + "군")}</span></td>
                <td><span class="excluded-univ">${escapeHtml(d.shortUniv)}</span> ${escapeHtml(d.major)} <span class="excluded-quota">${escapeHtml(d.quotaText)}</span></td>
                <td>${escapeHtml(reasonOf(d))}</td>
                <td class="right">${d.myScore.toFixed(2)}</td>
                <td class="right">${d.cutBold.toFixed(2)} <span class="val-neg">(${fmtSigned(-d.gapToBold, 2, "")})</span></td>
                <td class="right"><span class="prob-text-low">${fmtProb(d.passProb)}</span></td>
              </tr>`
            ).join("")}
          </tbody>
        </table>
      </div>
      <p class="excluded-note">※ 추정 합격확률은 소신선(20%) 아래로 지원선 간격을 연장한 참고치라 정확도가 낮습니다. 결격 학과는 응시 과목·등급 조건을 충족하지 못해 점수와 관계없이 지원할 수 없습니다.</p>
    `;
  }

  function renderAllExplorer() {
    renderFilterControls();
    renderTable();
  }

  // ================= DETAIL MODAL =================
  function openDetailModal(deptId) {
    const dept = getDeptById(deptId);
    if (!dept) return;
    state.modalDeptId = deptId;

    const modal = document.getElementById("detailModal");
    const vm = buildDeptVm(dept);

    document.getElementById("modalSub").innerHTML = `
      ${renderGroupPillHtml(dept, vm)}
      <span>${escapeHtml(dept.univ)}</span>
      <span>·</span>
      <span>구분: ${escapeHtml(dept.univType)}</span>
      <span>·</span>
      <span>기준: <code>${escapeHtml(dept.sourceLabel)}</code></span>
    `;
    document.getElementById("modalTitle").textContent = dept.major;

    const naesinLabel =
      dept.naesinKind === "gyogwa"
        ? "실질 교과 반영점수"
        : dept.naesinKind === "base"
          ? "환산식 기본점수 (내신란)"
          : "내신 반영점수";
    const naesinSub =
      dept.naesinKind === "gyogwa"
        ? "학생부 교과 성적 입력값 반영"
        : dept.naesinKind === "base"
          ? "대학 정시 공식 기본 가산분"
          : "내신 미반영 (수능 100%)";

    const renderPastCell = (val) => {
      if (val === null) return `<td>-</td>`;
      const isPass = dept.myPct <= val;
      return `<td class="${isPass ? "past-cell-pass" : "past-cell-miss"}" title="내 누백 ${dept.myPct.toFixed(3)}% vs ${val.toFixed(2)}%">${val.toFixed(2)}% ${isPass ? "✓" : "✕"}</td>`;
    };

    const ps = dept.pastStats;
    // 직전 연도 → 최근 가중 평균 → 단순 통과 횟수 순으로 제시 (오래된 연도일수록 합격권이 느슨해 단순 횟수는 낙관적)
    const passMark = (ok) => (ok ? `<span class="val-pos">이내 ✓</span>` : `<span class="val-neg">미달 ✕</span>`);
    const pastSummaryParts = [];
    if (ps.latestPass !== null) {
      pastSummaryParts.push(`직전 25.11 합격권 <strong>${ps.latestPass.toFixed(2)}%</strong> ${passMark(!ps.belowLatestPass)}`);
    }
    if (ps.weightedPass !== null) {
      pastSummaryParts.push(
        `최근 가중 평균 합격권 <strong>${ps.weightedPass.toFixed(2)}%</strong> ${passMark(ps.withinWeightedPass)}`
      );
    }
    if (ps.validYears > 0) {
      pastSummaryParts.push(
        `${ps.validYears}개년 중 ${ps.passWithinCount}회 합격권 · ${ps.top70WithinCount}회 상위 70% 이내`
      );
    }
    const pastSummaryText = ps.validYears > 0
      ? `내 누백 ${dept.myPct.toFixed(2)}% 기준 · ${pastSummaryParts.join(" · ")}`
      : "최근 5개년 비교 가능한 과거 입시결과가 없습니다.";

    document.getElementById("modalBody").innerHTML = `
      <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
        <div style="display:flex; align-items:center; flex-wrap:wrap; gap:6px;">
          ${statusBadgeHtml(dept, false)}
          ${vm.boundaryBadgeHtml}
          ${vm.pastWarnBadgeHtml}
        </div>
        <span class="num" style="font-size:13px; color:var(--text-secondary);" title="적정누백 ÷ 내 누백 기준 (${vm.pctRangeText} · ${vm.pctMarginText})">
          등수 여유(상대):
          <strong class="${vm.marginClass}" style="font-size:15px;">
            ${vm.pctRelShort}
          </strong>
        </span>
      </div>

      ${renderCutGaugeHtml(dept, true)}

      <div class="modal-grid num">
        <div class="modal-kv">
          <div class="modal-kv-label">총점 (대학별 판정 기준)</div>
          <div class="modal-kv-val" style="color:var(--accent);">${vm.scoreText}</div>
          <div class="modal-kv-sub">적정선 대비 <strong class="${vm.diffClass}">${vm.scoreDiffText}점</strong> · 예상선 대비 ${fmtSigned(dept.scoreDiffExpected, 2)}점</div>
        </div>
        <div class="modal-kv">
          <div class="modal-kv-label">수능 환산점수</div>
          <div class="modal-kv-val">${dept.suneung.toFixed(2)}</div>
          <div class="modal-kv-sub">대학별 반영비율 환산값</div>
        </div>
        <div class="modal-kv">
          <div class="modal-kv-label">${naesinLabel}</div>
          <div class="modal-kv-val">${dept.naesin.toFixed(2)}</div>
          <div class="modal-kv-sub">${naesinSub}</div>
        </div>
        <div class="modal-kv">
          <div class="modal-kv-label">내 전체 누백 (상대 위치)</div>
          <div class="modal-kv-val">${dept.myPct.toFixed(3)}%</div>
          <div class="modal-kv-sub">반영비율 비교 ${ADMISSION_DATA.length}개 중 ${dept.advantageRank}위 · 판정값 아님</div>
        </div>
        <div class="modal-kv">
          <div class="modal-kv-label">전국등수 (상대 위치)</div>
          <div class="modal-kv-val" style="font-size:14px;">${vm.rankRatioText}</div>
          <div class="modal-kv-sub">동점제외 누백 기준 등수</div>
        </div>
        <div class="modal-kv">
          <div class="modal-kv-label">모집정원 (변동성 참고)</div>
          <div class="modal-kv-val" style="color:var(--text-primary);">${escapeHtml(dept.quotaText)}</div>
          <div class="modal-kv-sub">추정 확률 계산에는 미반영</div>
        </div>
        <div class="modal-kv modal-kv-prob prob-${probLevel(dept.passProb)}">
          <div>
            <div class="modal-kv-label">추정 합격확률 (표준정규 근사 참고치)</div>
            <div class="modal-kv-sub">세 지원선 Φ(z) 보간·바깥 연장 · z = ${dept.passZ === null ? "-" : fmtSigned(dept.passZ, 2)} · 정원·경쟁률 미반영</div>
          </div>
          <div class="modal-kv-val prob-text-${probLevel(dept.passProb)}">${fmtProb(dept.passProb)}</div>
        </div>
      </div>

      <div class="modal-table-wrap">
        <table class="modal-table num">
          <thead>
            <tr>
              <th>지원선 구간 (분석표 기준)</th>
              <th>기준 점수</th>
              <th>내 점수 차이</th>
              <th>기준 누백</th>
              <th>누백 차이</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><strong>적정 지원선 (80%↑ 기준)</strong></td>
              <td>${dept.cutProper.toFixed(2)}</td>
              <td class="${dept.scoreDiffProper >= 0 ? "val-pos" : "val-neg"}" style="font-weight:700;">${fmtSigned(dept.scoreDiffProper, 2)}</td>
              <td>${dept.pctProper.toFixed(2)}%</td>
              <td class="${vm.marginClass}" style="font-weight:700;">${fmtSigned(dept.pctMargin, 3, "%p")}</td>
            </tr>
            <tr>
              <td><strong>예상 지원선 (50~79% 기준)</strong></td>
              <td>${dept.cutExpected.toFixed(2)}</td>
              <td class="${dept.scoreDiffExpected >= 0 ? "val-pos" : "val-neg"}" style="font-weight:700;">${fmtSigned(dept.scoreDiffExpected, 2)}</td>
              <td>${dept.pctExpected.toFixed(2)}%</td>
              <td class="${dept.pctExpected - dept.myPct >= 0 ? "val-pos" : "val-neg"}">${fmtSigned(dept.pctExpected - dept.myPct, 3, "%p")}</td>
            </tr>
            <tr>
              <td><strong>소신 지원선 (20% 기준)</strong></td>
              <td>${dept.cutBold.toFixed(2)}</td>
              <td class="${dept.scoreDiffBold >= 0 ? "val-pos" : "val-neg"}" style="font-weight:700;">${fmtSigned(dept.scoreDiffBold, 2)}</td>
              <td>${dept.pctBold.toFixed(2)}%</td>
              <td class="${dept.pctBold - dept.myPct >= 0 ? "val-pos" : "val-neg"}">${fmtSigned(dept.pctBold - dept.myPct, 3, "%p")}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="modal-past-section">
        <div class="modal-past-title">최근 5개년 과거 입시결과 (전체응시자 누백 % · 내 누백 대비 통과 여부)</div>
        <div style="font-size:11.5px; color:var(--text-muted); margin:-2px 0 6px;">※ 분석표의 예상누백은 대체로 직전 연도 합격권과 비슷하고 5개년 평균보다는 엄격합니다. 오래된 연도는 합격권이 느슨한 경우가 많아 단순 통과 횟수는 낙관적으로 보일 수 있으니, 직전 연도와 가중 평균(최근 우선: 26·23·20·11·20%)을 우선 참고하세요.</div>
        <div class="past-summary-bar num">
          <span>${pastSummaryText}</span>
          ${
            ps.belowLatestPass
              ? `<span class="tag-warn-past">직전 25.11 합격권(${ps.latestPass.toFixed(2)}%) 미달 주의</span>`
              : ""
          }
        </div>
        <div class="modal-table-wrap">
          <table class="modal-table num">
            <thead>
              <tr>
                <th>구분</th>
                ${PAST_YEARS.map((yr) => `<th>${yr.slice(0, 2)}.11 수능</th>`).join("")}
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>합격권</strong></td>
                ${dept.pastPass.map(renderPastCell).join("")}
              </tr>
              <tr>
                <td><strong>상위 70%</strong></td>
                ${dept.past70.map(renderPastCell).join("")}
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="modal-footnote">
        ${
          dept.hasStatusMismatch || dept.hasCutOrderError
            ? `<div class="footnote-alert">※ 데이터 검증 주의: 원본 구간('${escapeHtml(dept.status)}')과 환산점수 재계산 구간('${escapeHtml(dept.derivedStatus)}') 또는 지원선 순서에 이상이 감지되었습니다.</div>`
            : ""
        }
        ${
          dept.isBoundaryMismatch
            ? `<div class="footnote-alert">※ 경계보정 안내: 환산점수(${dept.myScore.toFixed(2)})가 적정선(${dept.cutProper.toFixed(2)})에 미세하게 미달해 <strong>예상 구간</strong>으로 판정되었으나, 0.01% 단위 누백 테이블의 동점자 평균 보정으로 누백 차이가 양수(${fmtSigned(dept.pctMargin, 3, "%p")})로 표기됩니다.</div>`
            : ""
        }
        <div>※ 추정 합격확률 산정 방식: 분석표의 세 기준점(적정=80%, 예상=50%, 소신=20%)에 <strong>표준정규분포 z값(+0.8416 / 0 / −0.8416)</strong>을 고정 대응시키고, 사이는 환산점수 선형 보간, 바깥 구간(80%↑·20%↓)은 인접 구간 기울기로 선형 연장한 뒤 표준정규 누적확률 <code>Φ(z)</code>로 산출한 <strong>수학적 참고 추정치</strong>입니다. <strong>모집정원 규모·실시간 경쟁률·미달·추가합격 변동은 반영되지 않습니다.</strong></div>
        <div>※ 지표 역할 구분: <strong>합격 구간 판정</strong>은 대학별 환산점수 비교로 결정되며, <strong>전체누백·전국등수</strong>는 이과(${fmtInt(DATA_META.pctBaseSci)}명)·문과(${fmtInt(DATA_META.pctBaseLib)}명) 수학 응시인원 합계(${fmtInt(DATA_META.totalApplicants)}명) 중 내 상대 위치를 대학 간 비교하기 위한 참고 지표입니다(전체누백은 동점 포함·제외 평균, 전국등수는 동점제외 기준).</div>
      </div>
    `;

    document.getElementById("modalFoot").innerHTML = `
      <span style="font-size:12px; color:var(--text-muted);">${escapeHtml(DATA_META.snapshotLabel)} 분석표 · 누백 기준 인원 ${fmtInt(DATA_META.totalApplicants)}명 (구간 분류 참고치)</span>
      <div style="display:flex; gap:8px;">
        <button type="button" class="btn" id="modalCloseBtn2">닫기</button>
        ${
          vm.canAdd
            ? `<button type="button" class="btn btn-primary" id="modalTogglePortfolioBtn">
                ${vm.isSelected ? `${dept.group}군 포트폴리오에서 빼기` : `+ ${dept.group}군 포트폴리오에 담기`}
               </button>`
            : ""
        }
      </div>
    `;

    document.getElementById("modalCloseBtn2").addEventListener("click", closeDetailModal);
    const toggleBtn = document.getElementById("modalTogglePortfolioBtn");
    if (toggleBtn) {
      toggleBtn.addEventListener("click", () => toggleDeptInPortfolio(dept));
    }

    modal.classList.add("open");
    openModalFocus(modal, document.getElementById("btnCloseModal"));
  }

  function closeDetailModal() {
    state.modalDeptId = null;
    const modal = document.getElementById("detailModal");
    if (!modal || !modal.classList.contains("open")) return;
    modal.classList.remove("open");
    closeModalFocus(modal);
  }

  // ================= EVENT BINDING & BOOT =================
  function bindEvents() {
    document.getElementById("btnClearPortfolio").addEventListener("click", () => {
      const prevPortfolio = { ...state.portfolio };
      const prevPresetId = state.activePresetId;
      if (!prevPortfolio["가"] && !prevPortfolio["나"] && !prevPortfolio["다"]) {
        showToast("이미 모든 원서 슬롯이 비어 있습니다.");
        return;
      }
      state.portfolio = { "가": null, "나": null, "다": null };
      state.activePresetId = null;
      renderPortfolio();
      renderTable();
      renderTop5();
      showToast("가·나·다군 원서 슬롯을 모두 비웠습니다.", {
        actionLabel: "되돌리기",
        duration: 5000,
        onAction: () => {
          state.portfolio = prevPortfolio;
          state.activePresetId = prevPresetId;
          renderPortfolio();
          renderTable();
          renderTop5();
          showToast("원서 조합을 복구했습니다.");
        }
      });
    });

    document.getElementById("btnSaveCombo").addEventListener("click", () => {
      const ids = {
        "가": state.portfolio["가"] ? state.portfolio["가"].id : null,
        "나": state.portfolio["나"] ? state.portfolio["나"].id : null,
        "다": state.portfolio["다"] ? state.portfolio["다"].id : null
      };
      if (!ids["가"] && !ids["나"] && !ids["다"]) {
        showToast("최소 1개 이상의 학과를 담은 후 저장할 수 있습니다.");
        return;
      }
      state.savedCombos.unshift({ savedAt: Date.now(), ids });
      if (state.savedCombos.length > MAX_SAVED_COMBOS) state.savedCombos.length = MAX_SAVED_COMBOS;
      persistSavedCombos();
      persistActivePortfolio();
      renderSavedCombos();
      showToast("현재 원서 조합을 저장했으며, 다음 방문 시에도 기본으로 표시됩니다.");
    });

    document.querySelectorAll("#top5Tabs .mini-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("#top5Tabs .mini-tab").forEach((b) => {
          b.classList.remove("active");
          b.setAttribute("aria-selected", "false");
        });
        btn.classList.add("active");
        btn.setAttribute("aria-selected", "true");
        state.top5Group = btn.dataset.group;
        renderTop5();
      });
    });

    document.querySelectorAll("#top5ModeTabs .mini-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("#top5ModeTabs .mini-tab").forEach((b) => {
          b.classList.remove("active");
          b.setAttribute("aria-selected", "false");
        });
        btn.classList.add("active");
        btn.setAttribute("aria-selected", "true");
        state.top5Mode = btn.dataset.mode;
        renderTop5();
      });
    });

    document.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      const tab = e.target.closest('[role="tab"]');
      const list = tab?.closest('[role="tablist"]');
      if (!tab || !list) return;
      const tabs = Array.from(list.querySelectorAll('[role="tab"]'));
      const idx = tabs.indexOf(tab);
      if (idx === -1) return;
      e.preventDefault();
      const next = tabs[(idx + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length];
      next.focus();
      next.click();
    });

    const debouncedSearch = debounce((val) => {
      state.filters.search = val;
      renderTable();
    }, 150);

    document.getElementById("searchInput").addEventListener("input", (e) => {
      const val = e.target.value;
      if (val === "") {
        state.filters.search = "";
        renderTable();
      } else {
        debouncedSearch(val);
      }
    });

    // 로컬 저장 데이터(조합·일정) JSON 백업/복원
    const backupBtn = document.getElementById("btnBackupJson");
    const restoreBtn = document.getElementById("btnRestoreJson");
    const restoreInput = document.getElementById("restoreJsonInput");

    if (backupBtn) {
      backupBtn.addEventListener("click", () => {
        const payload = {
          version: 1,
          exportedAt: new Date().toISOString(),
          dataSnapshotDate: DATA_META.snapshotDate,
          savedCombos: state.savedCombos,
          scheduleEvents: schedState.events
        };
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `jungsi-2027-backup-${getTodayLocalStr()}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        showToast("저장된 조합·일정을 JSON 파일로 백업했습니다.");
      });
    }

    if (restoreBtn && restoreInput) {
      restoreBtn.addEventListener("click", () => restoreInput.click());
      restoreInput.addEventListener("change", (e) => {
        const file = e.target.files && e.target.files[0];
        restoreInput.value = "";
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          try {
            const parsed = JSON.parse(String(reader.result || ""));
            if (!parsed || typeof parsed !== "object") throw new Error("Invalid backup object");

            let restoredParts = 0;
            if (Array.isArray(parsed.savedCombos)) {
              if (hasDataset()) {
                state.savedCombos = sanitizeSavedCombos(parsed.savedCombos);
                persistSavedCombos();
              } else {
                // 데이터가 없으면 검증을 미루고 원본을 보관합니다(데이터를 불러올 때 검증).
                saveJsonStorage(STORAGE_KEY_SAVED, parsed.savedCombos);
              }
              renderSavedCombos();
              restoredParts++;
            }
            if (Array.isArray(parsed.scheduleEvents)) {
              const validEvents = replaceRetiredEvents(sanitizeScheduleEvents(parsed.scheduleEvents));
              if (validEvents.length > 0) {
                schedState.events = validEvents;
                saveJsonStorage(STORAGE_KEY_SCHED_EVENTS, schedState.events);
                restoredParts++;
              }
            }

            if (restoredParts === 0) {
              showToast("복원할 수 있는 유효한 백업 항목이 없습니다.");
              return;
            }
            renderSchedHeaderInfo();
            if (schedState.viewMode === "calendar") renderSchedCalendar();
            else renderSchedTimeline();
            renderSchedSelectedPanel();
            showToast("백업 파일에서 로컬 데이터를 안전하게 복원했습니다.");
          } catch {
            showToast("올바른 JSON 백업 파일이 아닙니다.");
          }
        };
        reader.readAsText(file, "utf-8");
      });
    }

    document.getElementById("sortSelect").addEventListener("change", (e) => {
      state.filters.sort = e.target.value;
      renderTable();
    });

    document.getElementById("btnResetFilters").addEventListener("click", () => {
      state.filters = {
        group: "ALL",
        univ: "ALL",
        tier: "ALL",
        search: "",
        sort: "margin-desc"
      };
      document.getElementById("searchInput").value = "";
      document.getElementById("sortSelect").value = "margin-desc";
      renderAllExplorer();
      showToast("필터를 초기화했습니다.");
    });

    document.getElementById("confirmModalCancel")?.addEventListener("click", () => closeConfirmModal(false));
    document.getElementById("confirmModalClose")?.addEventListener("click", () => closeConfirmModal(false));
    document.getElementById("confirmModalOk")?.addEventListener("click", () => closeConfirmModal(true));
    document.getElementById("confirmModal")?.addEventListener("click", (e) => {
      if (e.target.id === "confirmModal") closeConfirmModal(false);
    });

    document.getElementById("btnCloseModal").addEventListener("click", closeDetailModal);
    document.getElementById("detailModal").addEventListener("click", (e) => {
      if (e.target.id === "detailModal") closeDetailModal();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (confirmResolver) {
          closeConfirmModal(false);
          return;
        }
        if (state.modalDeptId) closeDetailModal();
        closeSchedModal();
        closeUnivPickerModal();
      }
    });
  }

  // =========================================================================
  // SCHEDULE PLANNER MODULE (수능 후 정시 일정)
  // =========================================================================
  const SCHED_CAT_LABELS = {
    suneung: "수능",
    announce: "발표",
    register: "등록/접수",
    personal: "개인일정"
  };

  function getTodayLocalStr() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function isValidIsoDate(val) {
    if (typeof val !== "string" || !DATE_ISO_RE.test(val)) return false;
    const [y, m, d] = val.split("-").map(Number);
    const dt = new Date(y, m - 1, d);
    return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
  }

  function sanitizeScheduleEvents(rawList) {
    if (!Array.isArray(rawList)) return [];
    const seen = new Set();
    const cleaned = [];
    for (const ev of rawList) {
      if (!ev || typeof ev !== "object") continue;
      const id = typeof ev.id === "string" && ev.id.trim() ? ev.id.trim() : "";
      const title = typeof ev.title === "string" ? ev.title.trim() : "";
      if (!id || seen.has(id) || !title || !isValidIsoDate(ev.date)) continue;
      const category = VALID_SCHED_CATS.includes(ev.category) ? ev.category : "personal";
      seen.add(id);
      cleaned.push({
        id,
        date: ev.date,
        title,
        time: typeof ev.time === "string" ? ev.time.trim() : "",
        category,
        desc: typeof ev.desc === "string" ? ev.desc.trim() : ""
      });
    }
    return cleaned;
  }

  function loadValidatedStorage(key, sanitizer, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return JSON.parse(JSON.stringify(fallback));
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) throw new Error("Not array");
      const cleaned = sanitizer(parsed);
      if (cleaned.length !== parsed.length) {
        localStorage.setItem(key, JSON.stringify(cleaned));
      }
      return cleaned;
    } catch {
      const copy = JSON.parse(JSON.stringify(fallback));
      try {
        localStorage.setItem(key, JSON.stringify(copy));
      } catch {
        // ignore
      }
      return copy;
    }
  }

  function saveJsonStorage(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch {
      // ignore storage quota errors
    }
  }

  function getInitialFocusYM(todayStr) {
    const [y, m] = todayStr.split("-").map(Number);
    // 2026-11 ~ 2027-02 범위 내면 현재 월, 아니면 2026년 12월 기본 표시
    const ymNum = y * 100 + m;
    if (ymNum >= 202611 && ymNum <= 202702) {
      return { year: y, month: m };
    }
    return { year: 2026, month: 12 };
  }

  const initialTodayStr = getTodayLocalStr();
  const initYM = getInitialFocusYM(initialTodayStr);
  const schedState = {
    todayStr: initialTodayStr,
    viewMode: "calendar", // calendar | timeline
    currentYear: initYM.year,
    currentMonth: initYM.month,
    selectedDate: initialTodayStr,
    calFilter: "all",
    events: replaceRetiredEvents(
      loadValidatedStorage(STORAGE_KEY_SCHED_EVENTS, sanitizeScheduleEvents, SCHEDULE_DEFAULT_EVENTS)
    )
  };

  // 한 번 더한 뒤에는 표시를 남겨, 사용자가 지운 일정이 되살아나지 않게 합니다.
  try {
    if (!localStorage.getItem(STORAGE_KEY_SCHED_PERIODS)) {
      schedState.events = addPeriodEvents(schedState.events);
      localStorage.setItem(STORAGE_KEY_SCHED_EVENTS, JSON.stringify(schedState.events));
      localStorage.setItem(STORAGE_KEY_SCHED_PERIODS, "1");
    }
  } catch {
    // ignore storage access errors
  }

  let midnightTimerId = null;

  function syncScheduleToday(forceRender = false) {
    const latestToday = getTodayLocalStr();
    const dateChanged = latestToday !== schedState.todayStr;
    if (!dateChanged && !forceRender) return;

    const prevToday = schedState.todayStr;
    schedState.todayStr = latestToday;
    if (dateChanged && schedState.selectedDate === prevToday) {
      schedState.selectedDate = latestToday;
      const [y, m] = latestToday.split("-").map(Number);
      schedState.currentYear = y;
      schedState.currentMonth = m;
    }

    renderSchedHeaderInfo();
    if (schedState.viewMode === "calendar") renderSchedCalendar();
    else renderSchedTimeline();
    renderSchedSelectedPanel();
  }

  function scheduleMidnightRefresh() {
    clearTimeout(midnightTimerId);
    const now = new Date();
    const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 2);
    const msUntilMidnight = Math.max(1000, nextMidnight.getTime() - now.getTime());
    midnightTimerId = setTimeout(() => {
      syncScheduleToday(true);
      scheduleMidnightRefresh();
    }, msUntilMidnight);
  }

  function fmtKoreanDate(dateStr) {
    const [y, m, d] = dateStr.split("-").map(Number);
    const dt = new Date(y, m - 1, d);
    const days = ["일", "월", "화", "수", "목", "금", "토"];
    return `${y}년 ${m}월 ${d}일 (${days[dt.getDay()]})`;
  }

  function fmtShortDate(dateStr) {
    if (!dateStr) return "";
    const [, m, d] = dateStr.split("-").map(Number);
    return `${m}/${d}`;
  }

  function calcSchedDday(targetStr) {
    const [by, bm, bd] = schedState.todayStr.split("-").map(Number);
    const [ty, tm, td] = targetStr.split("-").map(Number);
    const base = new Date(by, bm - 1, bd);
    const target = new Date(ty, tm - 1, td);
    const diffDays = Math.round((target - base) / (1000 * 60 * 60 * 24));
    if (diffDays === 0) return "D-Day";
    return diffDays > 0 ? `D-${diffDays}` : `D+${Math.abs(diffDays)}`;
  }

  function renderSchedHeaderInfo() {
    const contextToday = document.getElementById("contextTodayDate");
    if (contextToday) {
      contextToday.textContent = fmtKoreanDate(schedState.todayStr);
    }
    const sub = document.getElementById("schedTodaySubtitle");
    if (sub) {
      sub.innerHTML =
        `일정 기준일(오늘): <strong>${fmtKoreanDate(schedState.todayStr)}</strong> · ` +
        `입시 데이터 스냅샷: <strong class="num">${escapeHtml(DATA_META.snapshotLabel)}</strong>`;
    }
    const todayBtn = document.getElementById("schedTodayBtn");
    if (todayBtn) {
      todayBtn.textContent = `오늘 (${fmtShortDate(schedState.todayStr)})`;
    }

    renderUnivDeadlines();

    const ddayWrap = document.getElementById("schedDdayBadges");
    if (!ddayWrap) return;
    ddayWrap.innerHTML = SCHEDULE_MILESTONES.map((m) => {
      const ddayText = calcSchedDday(m.date);
      const isPast = m.date < schedState.todayStr;
      return `
      <button type="button" class="sched-dday-chip tone-${m.tone}${isPast ? " is-past" : ""}" data-sched-jump="${m.date}" title="${m.date}로 이동${isPast ? " (지난 일정)" : ""}">
        <span>${escapeHtml(m.label)}</span>
        <span class="sched-dday-val num">${ddayText}</span>
      </button>
    `;
    }).join("");

    ddayWrap.querySelectorAll("[data-sched-jump]").forEach((btn) => {
      btn.addEventListener("click", () => jumpToSchedDate(btn.dataset.schedJump));
    });
  }

  // 희망대학별 접수·등록 마감, 경쟁률 공개 시각, 변환표준점수 공개 현황
  function renderUnivDeadlines() {
    const wrap = document.getElementById("univDeadlines");
    if (!wrap || typeof UNIV_APPLY_INFO === "undefined") return;
    const targetOrder = UNIVERSITY_ORDER.length ? UNIVERSITY_ORDER : DEFAULT_UNIVERSITY_ORDER;
    const list = targetOrder
      .filter((u) => UNIV_APPLY_INFO[u])
      .sort((a, b) => UNIV_APPLY_INFO[a].close.localeCompare(UNIV_APPLY_INFO[b].close));
    if (!list.length) {
      wrap.innerHTML = "";
      return;
    }
    const missing = targetOrder.filter((u) => !UNIV_APPLY_INFO[u]);
    const cell = (main, note, cls = "") => `<td${cls ? ` class="${cls}"` : ""}><strong>${escapeHtml(main)}</strong>${note ? `<span>${escapeHtml(note)}</span>` : ""}</td>`;
    const convCell = (conv) => {
      if (!conv) return cell("입학처 확인");
      if (!conv.date) return cell("미공개", `${conv.asOf} 기준`, "is-wait");
      const late = conv.date > DATA_META.snapshotDate;
      return cell(`${fmtShortDate(conv.date)} 공개`, conv.note + (late ? " · 분석표 이후" : ""), late ? "is-late" : "");
    };
    const rows = list
      .map((u) => {
        const info = UNIV_APPLY_INFO[u];
        const t = getApplyTimes(info.close);
        const name = info.url
          ? `<a href="${info.url}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(u)} 입학처 열기">${escapeHtml(u)}</a>`
          : escapeHtml(u);
        return `<tr><th scope="row">${name}${info.unofficial ? "*" : ""}</th>${cell(t.close, calcSchedDday(info.close.slice(0, 10)))}${cell(t.last)}${cell(t.final)}${cell(info.reg)}${cell(info.extra, info.extraNote)}${convCell(info.conv)}</tr>`;
      })
      .join("");
    const snap = fmtShortDate(DATA_META.snapshotDate);
    wrap.innerHTML = `
      <h3 class="univ-deadline-title">희망대학별 마감과 변환표준점수</h3>
      <div class="mock-matrix-wrap" tabindex="0" role="region" aria-label="희망대학별 마감과 변환표준점수 표">
        <table class="mock-matrix univ-deadline num"><thead><tr><th>대학</th><th>접수 마감</th><th>마지막 중간 경쟁률</th><th>최종 경쟁률</th><th>최초 등록 마감</th><th>추합 등록 마감</th><th>탐구 변환표준점수</th></tr></thead><tbody>${rows}</tbody></table>
      </div>
      <p class="mock-note">경쟁률은 마감 3시간 전이 마지막 공개이고, 최종은 다음 날 오전 9시입니다. '분석표 이후'는 지금 분석표(${snap} 기준)보다 늦게 공개되어 점수와 지원선이 달라질 수 있다는 뜻입니다. 새 분석표가 나오면 올려 주세요. 2026.12.28 확인 내용이며 접수 전 입학처에서 다시 확인하세요.${list.some((u) => UNIV_APPLY_INFO[u].unofficial) ? " * 표시 대학의 일정은 모집요강 원문이 아닌 기사·입시정보 사이트 기준입니다." : ""}${missing.length ? ` ${escapeHtml(missing.join(", "))}의 일정은 아직 정리되지 않았습니다.` : ""}</p>`;
  }

  function jumpToSchedDate(dateStr) {
    const [y, m] = dateStr.split("-").map(Number);
    schedState.currentYear = y;
    schedState.currentMonth = m;
    schedState.selectedDate = dateStr;
    if (schedState.viewMode !== "calendar") {
      setSchedViewMode("calendar");
    } else {
      renderSchedCalendar();
    }
    renderSchedSelectedPanel();
  }

  function setSchedViewMode(mode) {
    schedState.viewMode = mode;
    const calBtn = document.getElementById("schedModeCalBtn");
    const timeBtn = document.getElementById("schedModeTimeBtn");
    const monthNav = document.getElementById("schedMonthNavGroup");
    const calWrap = document.getElementById("schedCalendarWrap");
    const timeWrap = document.getElementById("schedTimelineWrap");
    const helper = document.getElementById("schedHelperText");

    if (mode === "calendar") {
      calBtn.classList.add("active");
      calBtn.setAttribute("aria-selected", "true");
      timeBtn.classList.remove("active");
      timeBtn.setAttribute("aria-selected", "false");
      monthNav.style.display = "flex";
      calWrap.style.display = "block";
      timeWrap.style.display = "none";
      helper.textContent = "날짜 클릭 시 상세 일정 확인";
      renderSchedCalendar();
    } else {
      timeBtn.classList.add("active");
      timeBtn.setAttribute("aria-selected", "true");
      calBtn.classList.remove("active");
      calBtn.setAttribute("aria-selected", "false");
      monthNav.style.display = "none";
      calWrap.style.display = "none";
      timeWrap.style.display = "flex";
      helper.textContent = "항목 클릭 시 하단 상세 패널에 해당 날짜 표시";
      renderSchedTimeline();
    }
  }

  function renderSchedCalendar() {
    const { currentYear, currentMonth, selectedDate, calFilter, events } = schedState;
    document.getElementById("schedMonthTitle").textContent = `${currentYear}년 ${currentMonth}월`;

    const currentYMKey = `${currentYear}-${String(currentMonth).padStart(2, "0")}`;
    document.querySelectorAll(".sched-jump-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.jump === currentYMKey);
    });

    const firstDay = new Date(currentYear, currentMonth - 1, 1).getDay();
    const daysInMonth = new Date(currentYear, currentMonth, 0).getDate();
    const totalCells = Math.ceil((firstDay + daysInMonth) / 7) * 7;

    let html = "";
    for (let i = 0; i < totalCells; i++) {
      const dayNum = i - firstDay + 1;
      if (dayNum < 1 || dayNum > daysInMonth) {
        html += `<div class="sched-cell empty"></div>`;
        continue;
      }

      const dateStr = `${currentYear}-${String(currentMonth).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
      const isToday = dateStr === schedState.todayStr;
      const isSelected = dateStr === selectedDate;
      const dow = i % 7;

      const dayEvents = events.filter((ev) => {
        if (ev.date !== dateStr) return false;
        if (calFilter !== "all" && ev.category !== calFilter) return false;
        return true;
      });

      const dayCls = isToday ? "today" : dow === 0 ? "sun" : dow === 6 ? "sat" : "";

      html += `
        <div class="sched-cell ${isSelected ? "selected" : ""} ${dayEvents.length > 0 ? "has-events" : ""}" data-sched-date="${dateStr}">
          <div class="sched-cell-top">
            <span class="sched-day-num num ${dayCls}">${dayNum}</span>
            ${isToday ? `<span class="sched-today-tag">오늘</span>` : ""}
          </div>
          <div class="sched-cell-dots" aria-hidden="true">
            ${dayEvents
              .slice(0, 3)
              .map((ev) => `<span class="sched-dot sched-dot-${ev.category}"></span>`)
              .join("")}
          </div>
          <div class="sched-cell-events">
            ${dayEvents
              .slice(0, 3)
              .map(
                (ev) => `
              <div class="sched-event-pill sched-pill-${ev.category}" title="${escapeHtml((ev.time ? ev.time + " " : "") + ev.title)}">
                ${escapeHtml(ev.title)}
              </div>
            `
              )
              .join("")}
            ${dayEvents.length > 3 ? `<div class="sched-more-label">+${dayEvents.length - 3}건 더보기</div>` : ""}
          </div>
        </div>
      `;
    }

    const grid = document.getElementById("schedCalendarGrid");
    grid.innerHTML = html;
    grid.querySelectorAll("[data-sched-date]").forEach((cell) => {
      const select = () => selectSchedDate(cell.dataset.schedDate);
      cell.addEventListener("click", select);
      makeKeyboardActivatable(cell, select);
    });
  }

  function renderSchedTimeline() {
    const { events, calFilter, selectedDate, todayStr } = schedState;
    const wrap = document.getElementById("schedTimelineWrap");

    const sorted = events
      .filter((ev) => calFilter === "all" || ev.category === calFilter)
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date));

    if (sorted.length === 0) {
      wrap.innerHTML = `<div class="sched-detail-empty">선택된 카테고리에 해당하는 일정이 없습니다.</div>`;
      return;
    }

    const renderGroupHtml = (list) => {
      const grouped = {};
      list.forEach((ev) => {
        const [y, m] = ev.date.split("-");
        const label = `${y}년 ${Number(m)}월`;
        if (!grouped[label]) grouped[label] = [];
        grouped[label].push(ev);
      });

      return Object.entries(grouped)
        .map(
          ([monthLabel, items]) => `
          <div>
            <div class="sched-tl-month-head">
              <span>${monthLabel}</span>
              <span class="sched-tl-month-count num">${items.length}건</span>
            </div>
            <div class="sched-tl-list">
              ${items
                .map((ev) => {
                  const isPast = ev.date < todayStr;
                  const isSelected = ev.date === selectedDate;
                  const catLabel = SCHED_CAT_LABELS[ev.category] || "일정";
                  return `
                    <div class="sched-tl-item ${isSelected ? "selected" : ""} ${isPast ? "past" : ""}" data-tl-date="${ev.date}">
                      <div class="sched-tl-left">
                        <div class="sched-tl-datebox num">
                          <div class="sched-tl-date">${fmtShortDate(ev.date)}</div>
                          <div class="sched-tl-dday">${calcSchedDday(ev.date)}</div>
                        </div>
                        <div class="sched-tl-info">
                          <div class="sched-tl-meta">
                            <span class="sched-event-pill sched-pill-${ev.category}">${catLabel}</span>
                            ${ev.time ? `<span class="sched-tl-time">${escapeHtml(ev.time)}</span>` : ""}
                          </div>
                          <div class="sched-tl-title">${escapeHtml(ev.title)}</div>
                          ${ev.desc ? `<div class="sched-tl-desc">${escapeHtml(ev.desc)}</div>` : ""}
                        </div>
                      </div>
                      <span style="color:var(--text-muted); font-size:12px; flex-shrink:0;">상세 ›</span>
                    </div>
                  `;
                })
                .join("")}
            </div>
          </div>
        `
        )
        .join("");
    };

    const upcoming = sorted.filter((ev) => ev.date >= todayStr);
    const past = sorted.filter((ev) => ev.date < todayStr);

    let html = "";
    if (upcoming.length > 0) {
      html += renderGroupHtml(upcoming);
    } else {
      html += `<div class="sched-detail-empty">예정된 향후 일정이 없습니다.</div>`;
    }

    if (past.length > 0) {
      html += `
        <details class="sched-past-details">
          <summary class="sched-past-summary">지난 일정 (${past.length}건)</summary>
          <div class="sched-past-body">
            ${renderGroupHtml(past)}
          </div>
        </details>
      `;
    }

    wrap.innerHTML = html;

    wrap.querySelectorAll("[data-tl-date]").forEach((row) => {
      const select = () => selectSchedDate(row.dataset.tlDate);
      row.addEventListener("click", select);
      makeKeyboardActivatable(row, select);
    });
  }

  function selectSchedDate(dateStr) {
    schedState.selectedDate = dateStr;
    if (schedState.viewMode === "calendar") renderSchedCalendar();
    else renderSchedTimeline();
    renderSchedSelectedPanel();
  }

  function renderSchedSelectedPanel() {
    const { selectedDate, events } = schedState;
    document.getElementById("schedSelectedDateTitle").textContent = `${fmtKoreanDate(selectedDate)} (${calcSchedDday(selectedDate)})`;

    const container = document.getElementById("schedSelectedDateBody");
    const dayEvents = events.filter((ev) => ev.date === selectedDate);

    let html = "";
    if (dayEvents.length === 0) {
      html += `
        <div class="sched-detail-empty">
          이 날짜에 등록된 일정이 없습니다. 우측 상단 <strong>+ 이 날짜에 일정 추가</strong> 버튼으로 일정을 기록할 수 있습니다.
        </div>
      `;
    } else {
      html += dayEvents
        .map((ev) => {
          const catLabel = SCHED_CAT_LABELS[ev.category] || "일정";
          const isCustom = ev.id.startsWith("custom-");
          return `
            <div class="sched-detail-item tone-${ev.category}">
              <div>
                <div class="sched-detail-badges">
                  <span class="sched-event-pill sched-pill-${ev.category}">${catLabel}</span>
                  ${ev.time ? `<span class="sched-time-chip">⏰ ${escapeHtml(ev.time)}</span>` : ""}
                  ${isCustom ? `<span class="sched-custom-chip">직접 추가</span>` : ""}
                </div>
                <h4 class="sched-detail-item-title">${escapeHtml(ev.title)}</h4>
                ${ev.desc ? `<p class="sched-detail-item-desc">${escapeHtml(ev.desc)}</p>` : ""}
              </div>
              <button type="button" class="sched-del-btn" data-del-event="${ev.id}" title="일정 삭제" aria-label="일정 삭제">×</button>
            </div>
          `;
        })
        .join("");
    }

    container.innerHTML = html;

    container.querySelectorAll("[data-del-event]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const delId = btn.dataset.delEvent;
        const delIdx = schedState.events.findIndex((e) => e.id === delId);
        if (delIdx === -1) return;
        const removed = schedState.events[delIdx];
        schedState.events = schedState.events.filter((e) => e.id !== delId);
        saveJsonStorage(STORAGE_KEY_SCHED_EVENTS, schedState.events);
        if (schedState.viewMode === "calendar") renderSchedCalendar();
        else renderSchedTimeline();
        renderSchedSelectedPanel();
        showToast("일정이 삭제되었습니다.", {
          actionLabel: "되돌리기",
          duration: 5000,
          onAction: () => {
            if (!schedState.events.some((e) => e.id === removed.id)) {
              const next = schedState.events.slice();
              next.splice(Math.min(delIdx, next.length), 0, removed);
              schedState.events = next;
              saveJsonStorage(STORAGE_KEY_SCHED_EVENTS, schedState.events);
              if (schedState.viewMode === "calendar") renderSchedCalendar();
              else renderSchedTimeline();
              renderSchedSelectedPanel();
              showToast("삭제된 일정을 복구했습니다.");
            }
          }
        });
      });
    });
  }

  function openSchedModal() {
    const modal = document.getElementById("schedEventModal");
    document.getElementById("schedEventDateInput").value = schedState.selectedDate;
    modal.classList.add("open");
    openModalFocus(modal, document.getElementById("schedEventTitleInput"));
  }

  function closeSchedModal() {
    const modal = document.getElementById("schedEventModal");
    if (!modal || !modal.classList.contains("open")) return;
    modal.classList.remove("open");
    closeModalFocus(modal);
  }

  function bindScheduleEvents() {
    document.getElementById("schedModeCalBtn").addEventListener("click", () => setSchedViewMode("calendar"));
    document.getElementById("schedModeTimeBtn").addEventListener("click", () => setSchedViewMode("timeline"));

    document.getElementById("schedPrevMonthBtn").addEventListener("click", () => {
      if (schedState.currentMonth === 1) {
        schedState.currentYear -= 1;
        schedState.currentMonth = 12;
      } else {
        schedState.currentMonth -= 1;
      }
      renderSchedCalendar();
    });

    document.getElementById("schedNextMonthBtn").addEventListener("click", () => {
      if (schedState.currentMonth === 12) {
        schedState.currentYear += 1;
        schedState.currentMonth = 1;
      } else {
        schedState.currentMonth += 1;
      }
      renderSchedCalendar();
    });

    document.querySelectorAll(".sched-jump-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const [y, m] = btn.dataset.jump.split("-").map(Number);
        schedState.currentYear = y;
        schedState.currentMonth = m;
        renderSchedCalendar();
      });
    });

    document.getElementById("schedTodayBtn").addEventListener("click", () => {
      syncScheduleToday();
      jumpToSchedDate(schedState.todayStr);
    });

    document.querySelectorAll("#schedCatFilters .sched-cat-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        schedState.calFilter = btn.dataset.cat;
        document.querySelectorAll("#schedCatFilters .sched-cat-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        if (schedState.viewMode === "calendar") renderSchedCalendar();
        else renderSchedTimeline();
      });
    });

    document.getElementById("schedOpenAddModalBtn").addEventListener("click", openSchedModal);
    document.getElementById("schedPanelAddBtn").addEventListener("click", openSchedModal);
    document.getElementById("schedCloseModalBtn").addEventListener("click", closeSchedModal);
    document.getElementById("schedCancelModalBtn").addEventListener("click", closeSchedModal);
    document.getElementById("schedEventModal").addEventListener("click", (e) => {
      if (e.target.id === "schedEventModal") closeSchedModal();
    });

    document.getElementById("schedAddEventForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const date = document.getElementById("schedEventDateInput").value;
      const title = document.getElementById("schedEventTitleInput").value.trim();
      const time = document.getElementById("schedEventTimeInput").value.trim();
      const category = document.getElementById("schedEventCatInput").value;
      const desc = document.getElementById("schedEventDescInput").value.trim();
      if (!date || !title) return;

      schedState.events.push({
        id: "custom-" + Date.now(),
        date,
        title,
        time,
        category,
        desc
      });
      saveJsonStorage(STORAGE_KEY_SCHED_EVENTS, schedState.events);

      const [y, m] = date.split("-").map(Number);
      schedState.currentYear = y;
      schedState.currentMonth = m;
      schedState.selectedDate = date;

      document.getElementById("schedAddEventForm").reset();
      closeSchedModal();
      if (schedState.viewMode === "calendar") renderSchedCalendar();
      else renderSchedTimeline();
      renderSchedSelectedPanel();
      showToast("새 일정이 추가되었습니다.");
    });
  }

  function initSchedulePlanner() {
    bindScheduleEvents();
    renderSchedHeaderInfo();
    renderSchedCalendar();
    renderSchedSelectedPanel();
    scheduleMidnightRefresh();

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") {
        syncScheduleToday();
        scheduleMidnightRefresh();
      }
    });
    window.addEventListener("focus", () => {
      syncScheduleToday();
    });
  }

  function initMobileBottomNav() {
    const mobLinks = Array.from(document.querySelectorAll("#mobileBottomNav .mob-nav-item"));
    const desktopLinks = Array.from(document.querySelectorAll("#desktopStickyNav a[data-section]"));
    const allLinks = [...mobLinks, ...desktopLinks];
    if (allLinks.length === 0) return;

    const sectionIds = Array.from(new Set(allLinks.map((a) => a.dataset.section).filter(Boolean)));
    const sections = sectionIds.map((id) => document.getElementById(id)).filter(Boolean);

    const setActive = (id) => {
      mobLinks.forEach((a) => a.classList.toggle("active", a.dataset.section === id));
      desktopLinks.forEach((a) => {
        if (a.dataset.section === id) a.setAttribute("aria-current", "location");
        else a.removeAttribute("aria-current");
      });
    };

    allLinks.forEach((a) => {
      a.addEventListener("click", () => setActive(a.dataset.section));
    });

    let ticking = false;
    const updateActiveOnScroll = () => {
      ticking = false;
      const visibleSections = sections.filter((sec) => sec.offsetParent !== null);
      if (visibleSections.length === 0) return;
      const anchorY = window.innerHeight * 0.32;
      let currentId = visibleSections[0].id;
      for (const sec of visibleSections) {
        if (sec.getBoundingClientRect().top <= anchorY) {
          currentId = sec.id;
        }
      }
      if (currentId) setActive(currentId);
    };

    window.addEventListener(
      "scroll",
      () => {
        if (!ticking) {
          ticking = true;
          requestAnimationFrame(updateActiveOnScroll);
        }
      },
      { passive: true }
    );
    updateActiveOnScroll();
  }

  // ================= TARGET UNIVERSITY PICKER & ALL-UNIV .XLSB UPLOAD =================
  const EXCEL_KNOWN_CODES = {
    이화여자대학교: { code: "EWHA", short: "이화여대" },
    고려대학교: { code: "KU", short: "고려대" },
    서강대학교: { code: "SGU", short: "서강대" },
    성균관대학교: { code: "SKKU", short: "성균관대" },
    중앙대학교: { code: "CAU", short: "중앙대" },
    한양대학교: { code: "HYU", short: "한양대" }
  };
  const SHORT_UNIV_ALIASES = {
    이화여자대학교: "이화여대",
    한국외국어대학교: "한국외대",
    서울시립대학교: "서울시립대",
    숙명여자대학교: "숙명여대",
    성신여자대학교: "성신여대",
    서울여자대학교: "서울여대",
    동덕여자대학교: "동덕여대",
    덕성여자대학교: "덕성여대",
    광주여자대학교: "광주여대",
    서울과학기술대학교: "서울과기대",
    한국항공대학교: "한국항공대",
    한국교원대학교: "한국교원대",
    한국해양대학교: "한국해양대",
    한국교통대학교: "한국교통대",
    한국공학대학교: "한국공학대",
    한국기술교육대학교: "한국기술교대",
    포항공과대학교: "포스텍",
    한국과학기술원: "KAIST",
    울산과학기술원: "UNIST",
    광주과학기술원: "GIST",
    대구경북과학기술원: "DGIST",
    한국에너지공과대학교: "켄텍"
  };

  function toShortUnivName(fullName) {
    const name = String(fullName || "").trim();
    if (EXCEL_KNOWN_CODES[name]) return EXCEL_KNOWN_CODES[name].short;
    if (SHORT_UNIV_ALIASES[name]) return SHORT_UNIV_ALIASES[name];
    return name
      .replace(/여자대학교$/, "여대")
      .replace(/교육대학교$/, "교대")
      .replace(/대학교$/, "대")
      .replace(/대학$/, "대");
  }

  const EXCEL_ADMIT_STATUSES = ["적정점수 이상", "예상점수 이상", "소신점수 이상"];
  const SHEETJS_URLS = [
    "https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js",
    "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js"
  ];
  let sheetJsLoadPromise = null;
  let uploadedFileMeta = null;
  let pickerDraftSet = new Set();

  function loadSheetJs() {
    if (window.XLSX && typeof window.XLSX.read === "function") {
      return Promise.resolve(window.XLSX);
    }
    if (sheetJsLoadPromise) return sheetJsLoadPromise;

    const loadScript = (url) =>
      new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = url;
        s.async = true;
        s.onload = () => (window.XLSX ? resolve(window.XLSX) : reject(new Error("XLSX not found")));
        s.onerror = () => reject(new Error(`Failed to load ${url}`));
        document.head.appendChild(s);
      });

    sheetJsLoadPromise = SHEETJS_URLS.reduce(
      (chain, url) => chain.catch(() => loadScript(url)),
      Promise.reject()
    ).catch((err) => {
      sheetJsLoadPromise = null;
      throw err;
    });
    return sheetJsLoadPromise;
  }

  function extractSnapshotDateFromName(fileName) {
    const matches = String(fileName || "").match(/20\d{2}(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])/g);
    if (matches && matches.length > 0) {
      const ymd = matches[matches.length - 1];
      const y = ymd.slice(0, 4);
      const m = ymd.slice(4, 6);
      const d = ymd.slice(6, 8);
      return { snapshotDate: `${y}-${m}-${d}`, snapshotLabel: `${y}.${m}.${d}` };
    }
    const today = getTodayLocalStr();
    return { snapshotDate: today, snapshotLabel: today.replace(/-/g, ".") };
  }

  function parseGoseongWorkbook(arrayBuffer, fileName) {
    const XLSX = window.XLSX;
    const data = new Uint8Array(arrayBuffer);
    let wb = XLSX.read(data, { type: "array", sheets: ["전체기준분석결과"] });
    let sheetName = wb.Sheets["전체기준분석결과"] ? "전체기준분석결과" : null;
    if (!sheetName) {
      wb = XLSX.read(data, { type: "array" });
      sheetName =
        wb.SheetNames.find((n) => n === "전체기준분석결과") ||
        wb.SheetNames.find((n) => n.includes("전체기준") && n.includes("분석결과")) ||
        wb.SheetNames[0];
    }
    const ws = sheetName ? wb.Sheets[sheetName] : null;
    if (!ws) throw new Error("'전체기준분석결과' 시트를 찾을 수 없습니다.");

    const matrix = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: "" });
    let headerIdx = -1;
    let univCol = 1;
    for (let i = 0; i < Math.min(matrix.length, 20); i++) {
      const row = matrix[i];
      if (!Array.isArray(row)) continue;
      const uIdx = row.findIndex((c) => String(c).trim() === "대학교");
      const mIdx = row.findIndex((c) => String(c).trim() === "전공");
      const sIdx = row.findIndex((c) => String(c).trim() === "합격가능성");
      if (uIdx >= 0 && mIdx === uIdx + 1 && sIdx === uIdx + 2) {
        headerIdx = i;
        univCol = uIdx;
        break;
      }
    }
    if (headerIdx < 0) {
      throw new Error("고속성장 분석결과 헤더(대학교·전공·합격가능성)를 찾지 못했습니다.");
    }

    const c = (offset) => univCol + offset;
    const toNum = (v) => {
      if (typeof v === "number") return Number.isFinite(v) ? v : NaN;
      const s = String(v ?? "").replace(/,/g, "").trim();
      return s === "" ? NaN : Number(s);
    };
    const r2 = (v) => Number(toNum(v).toFixed(2));
    const r3 = (v) => Number(toNum(v).toFixed(3));
    const toPastArr = (row, startCol) => {
      const out = [];
      for (let k = 0; k < 5; k++) {
        const val = toNum(row[startCol + k]);
        out.push(Number.isFinite(val) ? Number(val.toFixed(2)) : null);
      }
      return out;
    };

    const rawAdmitByStatus = { "적정점수 이상": [], "예상점수 이상": [], "소신점수 이상": [] };
    const excludedRecords = [];
    const seen = new Set();
    let detectedTotalApplicants = null;

    for (let i = headerIdx + 1; i < matrix.length; i++) {
      const row = matrix[i];
      if (!Array.isArray(row)) continue;
      const univ = String(row[c(0)] ?? "").trim();
      if (!univ) continue;

      const status = String(row[c(2)] ?? "").trim();
      if (!status) continue;
      const major = String(row[c(1)] ?? "").trim();
      const group = String(row[c(25)] ?? "").trim();
      if (!major || !VALID_GROUPS.includes(group)) continue;

      const shortUniv = toShortUnivName(univ);
      const idPrefix = EXCEL_KNOWN_CODES[univ] ? EXCEL_KNOWN_CODES[univ].code : shortUniv;
      const id = `${idPrefix}-${major}-${group}`;
      if (seen.has(id)) continue;
      seen.add(id);

      const univType = String(row[c(24)] ?? "").trim();
      const quota = group === "수시이월" ? 0 : Math.round(toNum(row[c(26)]) || 0);
      const rankParts = String(row[c(7)] ?? "").split(/[／/]/);
      const rank = parseInt(String(rankParts[0] || "").replace(/,/g, "").trim(), 10) || 0;
      if (!detectedTotalApplicants && rankParts[1]) {
        const tot = parseInt(String(rankParts[1]).replace(/,/g, "").trim(), 10);
        if (Number.isFinite(tot) && tot > 10000) detectedTotalApplicants = tot;
      }

      if (EXCEL_ADMIT_STATUSES.includes(status)) {
        const rec = {
          id,
          univ,
          shortUniv,
          univType,
          major,
          group,
          status,
          suneung: r2(row[c(3)]),
          naesin: r2(row[c(4)]),
          myScore: r2(row[c(5)]),
          myPct: r3(row[c(6)]),
          rank,
          cutProper: r2(row[c(8)]),
          cutExpected: r2(row[c(9)]),
          cutBold: r2(row[c(10)]),
          pctProper: r2(row[c(11)]),
          pctExpected: r2(row[c(12)]),
          pctBold: r2(row[c(13)]),
          quota,
          pastPass: toPastArr(row, c(14)),
          past70: toPastArr(row, c(19))
        };
        if (Number.isFinite(rec.myScore) && Number.isFinite(rec.cutProper)) {
          rawAdmitByStatus[status].push(rec);
        }
      } else {
        const exc = {
          id,
          univ,
          shortUniv,
          univType,
          major,
          group,
          status,
          myScore: r2(row[c(5)]),
          myPct: r3(row[c(6)]),
          cutProper: r2(row[c(8)]),
          cutExpected: r2(row[c(9)]),
          cutBold: r2(row[c(10)]),
          pctBold: r2(row[c(13)]),
          quota
        };
        if (Number.isFinite(exc.myScore) && Number.isFinite(exc.cutBold)) {
          excludedRecords.push(exc);
        }
      }
    }

    const admitRecords = [
      ...rawAdmitByStatus["적정점수 이상"],
      ...rawAdmitByStatus["예상점수 이상"],
      ...rawAdmitByStatus["소신점수 이상"]
    ];

    if (admitRecords.length === 0) {
      throw new Error(
        "지원 가능 데이터를 찾지 못했습니다. Excel에서 점수를 입력하고 저장한 .xlsb 파일인지 확인하세요."
      );
    }

    const { snapshotDate, snapshotLabel } = extractSnapshotDateFromName(fileName);
    return {
      fileName: String(fileName || "업로드 파일"),
      snapshotDate,
      snapshotLabel,
      totalApplicants: detectedTotalApplicants || DEFAULT_DATA_META.totalApplicants,
      admitRecords,
      excludedRecords,
      isFullPool: true
    };
  }

  function persistTargetUnivs(univList) {
    try {
      localStorage.setItem(STORAGE_KEY_TARGET_UNIVS, JSON.stringify(univList));
    } catch {
      // ignore storage errors
    }
  }

  function loadStoredTargetUnivs() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_TARGET_UNIVS);
      if (!raw) return null;
      const arr = JSON.parse(raw);
      return Array.isArray(arr) && arr.length > 0 ? arr.filter((x) => typeof x === "string") : null;
    } catch {
      return null;
    }
  }

  // 지금 화면의 분석표를 저장·공유용으로 묶는다
  function buildCompactDataset(fileName) {
    const selectedSet = new Set(UNIVERSITY_ORDER);
    return {
      fileName,
      snapshotDate: DATA_META.snapshotDate,
      snapshotLabel: DATA_META.snapshotLabel,
      totalApplicants: DATA_META.totalApplicants,
      selectedUnivs: UNIVERSITY_ORDER.slice(),
      admitRecords: ALL_ADMIT_POOL.filter((r) => selectedSet.has(r.shortUniv)),
      excludedRecords: ALL_EXCLUDED_POOL.filter((r) => selectedSet.has(r.shortUniv))
    };
  }

  // 가족 공유(mock.js): 암호화 파일에 분석표를 담고, 비밀번호가 맞으면 저장 없이 화면에만 적용한다
  window.AdmissionShare = {
    export() {
      const data = buildCompactDataset(uploadedFileMeta ? uploadedFileMeta.fileName : "가족 공유");
      return data.admitRecords.length ? data : null;
    },
    apply(payload) {
      const isFirstLoad = !hasDataset();
      applyRuntimeDataset({ ...payload, isFullPool: false });
      // 첫 적용은 저장해 둔 조합을 먼저 되살려야 빈 슬롯으로 덮어쓰지 않습니다.
      if (isFirstLoad) restoreInitialPortfolio();
      refreshAllForDataset(true);
    }
  };

  function persistUploadedSelectionCompact() {
    if (!uploadedFileMeta) return;
    try {
      const compactPayload = buildCompactDataset(uploadedFileMeta.fileName);
      localStorage.setItem(STORAGE_KEY_UPLOADED_DATA, JSON.stringify(compactPayload));
    } catch {
      // ignore storage quota errors
    }
  }

  function updateUploadedSourceBadge(fileName) {
    const badge = document.getElementById("uploadedSourceBadge");
    const nameEl = document.getElementById("uploadedFileName");
    if (!badge || !nameEl) return;
    if (fileName) {
      nameEl.textContent = fileName;
      badge.hidden = false;
    } else {
      nameEl.textContent = "";
      badge.hidden = true;
    }
  }

  function renderTargetUnivBar() {
    const countEl = document.getElementById("targetUnivCount");
    const chipsEl = document.getElementById("targetUnivChips");
    if (!countEl || !chipsEl) return;

    const availTotal = getAvailableUniversities().length;
    countEl.textContent =
      availTotal > UNIVERSITY_ORDER.length
        ? `${UNIVERSITY_ORDER.length} / ${availTotal}개교`
        : `${UNIVERSITY_ORDER.length}개교`;

    const canRemove = UNIVERSITY_ORDER.length > 1;
    chipsEl.innerHTML = UNIVERSITY_ORDER.map(
      (u) => `
      <span class="target-univ-chip">
        <span>${escapeHtml(u)}</span>
        ${
          canRemove
            ? `<button type="button" class="target-univ-chip-del" data-remove-target-univ="${escapeHtml(u)}" title="${escapeHtml(u)} 제외">×</button>`
            : ""
        }
      </span>
    `
    ).join("");

    chipsEl.querySelectorAll("[data-remove-target-univ]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.dataset.removeTargetUniv;
        const next = UNIVERSITY_ORDER.filter((u) => u !== target);
        if (next.length === 0) return;
        applyTargetUnivSelection(next);
        showToast(`${target}을(를) 희망대학에서 제외했습니다.`);
      });
    });
  }

  function applyTargetUnivSelection(selectedList) {
    setTargetUniversities(selectedList);
    persistTargetUnivs(UNIVERSITY_ORDER);
    persistUploadedSelectionCompact();
    if (state.filters.univ !== "ALL" && !UNIVERSITY_ORDER.includes(state.filters.univ)) {
      state.filters.univ = "ALL";
    }
    refreshAllForDataset(true);
  }

  function renderUnivPickerPresets() {
    const wrap = document.getElementById("univPickerPresets");
    if (!wrap) return;
    const availList = getAvailableUniversities();
    const availSet = new Set(availList.map((u) => u.shortUniv));

    const groups = [
      { label: `기본 ${DEFAULT_UNIVERSITY_ORDER.length}개교`, univs: DEFAULT_UNIVERSITY_ORDER },
      { label: "SKY", univs: ["서울대", "연세대", "고려대"] },
      { label: "서성한", univs: ["서강대", "성균관대", "한양대"] },
      { label: "중경외시", univs: ["중앙대", "경희대", "한국외대", "서울시립대"] },
      { label: "건동홍", univs: ["건국대", "동국대", "홍익대"] }
    ];

    const buttons = [];
    groups.forEach((g) => {
      const matched = g.univs.filter((u) => availSet.has(u));
      if (matched.length >= 2) {
        buttons.push(
          `<button type="button" class="btn btn-sm" data-univ-preset="${escapeHtml(matched.join(","))}">+ ${escapeHtml(g.label)}</button>`
        );
      }
    });
    buttons.push(`<button type="button" class="btn btn-sm" data-univ-action="all-visible">현재 목록 전체</button>`);
    buttons.push(`<button type="button" class="btn btn-sm" data-univ-action="clear">선택 초기화</button>`);
    wrap.innerHTML = buttons.join("");

    wrap.querySelectorAll("[data-univ-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        btn.dataset.univPreset.split(",").forEach((u) => pickerDraftSet.add(u));
        renderUnivPickerGrid();
      });
    });

    const allVisBtn = wrap.querySelector('[data-univ-action="all-visible"]');
    if (allVisBtn) {
      allVisBtn.addEventListener("click", () => {
        getFilteredPickerUnivs().forEach((u) => pickerDraftSet.add(u.shortUniv));
        renderUnivPickerGrid();
      });
    }

    const clearBtn = wrap.querySelector('[data-univ-action="clear"]');
    if (clearBtn) {
      clearBtn.addEventListener("click", () => {
        pickerDraftSet.clear();
        renderUnivPickerGrid();
      });
    }
  }

  function getFilteredPickerUnivs() {
    const q = (document.getElementById("univPickerSearch")?.value || "").trim().toLowerCase();
    const viableOnly = Boolean(document.getElementById("univPickerViableOnly")?.checked);
    return getAvailableUniversities().filter((u) => {
      if (viableOnly && u.totalAdmit === 0) return false;
      if (q && !u.shortUniv.toLowerCase().includes(q) && !u.univ.toLowerCase().includes(q)) return false;
      return true;
    });
  }

  function renderUnivPickerGrid() {
    const grid = document.getElementById("univPickerGrid");
    const infoEl = document.getElementById("univPickerSelectedInfo");
    const applyBtn = document.getElementById("btnApplyUnivPicker");
    if (!grid) return;

    const list = getFilteredPickerUnivs();
    if (list.length === 0) {
      grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1; padding:24px;">조건에 맞는 대학이 없습니다. 검색어 또는 필터를 조정해 보세요.</div>`;
    } else {
      grid.innerHTML = list
        .map((u) => {
          const checked = pickerDraftSet.has(u.shortUniv);
          const countParts = [];
          if (u.safe) countParts.push(`<span class="tier-num-safe">적정 ${u.safe}</span>`);
          if (u.fit) countParts.push(`<span class="tier-num-fit">예상 ${u.fit}</span>`);
          if (u.bold) countParts.push(`<span class="tier-num-bold">소신 ${u.bold}</span>`);
          if (countParts.length === 0) countParts.push(`<span>제외 ${u.excluded}</span>`);
          return `
            <label class="univ-pick-card ${checked ? "is-checked" : ""}">
              <input type="checkbox" value="${escapeHtml(u.shortUniv)}" ${checked ? "checked" : ""} />
              <span class="univ-pick-info">
                <span class="univ-pick-name" title="${escapeHtml(u.univ)}">${escapeHtml(u.shortUniv)}</span>
                <span class="univ-pick-counts num">${countParts.join(" · ")}</span>
              </span>
            </label>
          `;
        })
        .join("");

      grid.querySelectorAll('input[type="checkbox"]').forEach((chk) => {
        chk.addEventListener("change", () => {
          if (chk.checked) pickerDraftSet.add(chk.value);
          else pickerDraftSet.delete(chk.value);
          chk.closest(".univ-pick-card")?.classList.toggle("is-checked", chk.checked);
          updateUnivPickerFooter();
        });
      });
    }
    updateUnivPickerFooter();
  }

  function updateUnivPickerFooter() {
    const infoEl = document.getElementById("univPickerSelectedInfo");
    const applyBtn = document.getElementById("btnApplyUnivPicker");
    const n = pickerDraftSet.size;
    if (infoEl) infoEl.textContent = `${n}개교 선택됨`;
    if (applyBtn) applyBtn.disabled = n === 0;
  }

  function openUnivPickerModal() {
    const modal = document.getElementById("univPickerModal");
    if (!modal) return;
    pickerDraftSet = new Set(UNIVERSITY_ORDER);
    const searchEl = document.getElementById("univPickerSearch");
    if (searchEl) searchEl.value = "";
    const viableChk = document.getElementById("univPickerViableOnly");
    if (viableChk) viableChk.checked = true;

    const avail = getAvailableUniversities();
    const hintEl = document.getElementById("univPickerHint");
    if (hintEl) {
      if (IS_FULL_POOL_UPLOADED) {
        hintEl.innerHTML = `업로드된 엑셀의 전국 <strong>${fmtInt(avail.length)}개 대학</strong> 중 분석할 희망대학을 자유롭게 선택할 수 있습니다.`;
      } else {
        hintEl.innerHTML = `현재 이 브라우저에 저장된 <strong>${fmtInt(avail.length)}개 대학</strong> 중 선택할 수 있습니다. 서울대·연세대·경희대 등 다른 대학을 추가하려면 상단의 <strong>고속성장 엑셀 업로드</strong>로 <code>.xlsb</code> 파일을 불러오세요.`;
      }
    }

    renderUnivPickerPresets();
    renderUnivPickerGrid();
    modal.classList.add("open");
    openModalFocus(modal, document.getElementById("univPickerSearch"));
  }

  function closeUnivPickerModal() {
    const modal = document.getElementById("univPickerModal");
    if (!modal || !modal.classList.contains("open")) return;
    modal.classList.remove("open");
    closeModalFocus(modal);
  }

  function bindUnivPickerEvents() {
    const openBtn = document.getElementById("btnOpenUnivPicker");
    const closeBtn = document.getElementById("btnCloseUnivPicker");
    const cancelBtn = document.getElementById("btnCancelUnivPicker");
    const applyBtn = document.getElementById("btnApplyUnivPicker");
    const modal = document.getElementById("univPickerModal");
    const searchEl = document.getElementById("univPickerSearch");
    const viableChk = document.getElementById("univPickerViableOnly");

    if (openBtn) openBtn.addEventListener("click", openUnivPickerModal);
    if (closeBtn) closeBtn.addEventListener("click", closeUnivPickerModal);
    if (cancelBtn) cancelBtn.addEventListener("click", closeUnivPickerModal);
    if (modal) {
      modal.addEventListener("click", (e) => {
        if (e.target === modal) closeUnivPickerModal();
      });
    }
    if (searchEl) searchEl.addEventListener("input", renderUnivPickerGrid);
    if (viableChk) viableChk.addEventListener("change", renderUnivPickerGrid);
    if (applyBtn) {
      applyBtn.addEventListener("click", () => {
        const selected = Array.from(pickerDraftSet);
        if (selected.length === 0) {
          showToast("최소 1개 이상의 희망대학을 선택하세요.");
          return;
        }
        applyTargetUnivSelection(selected);
        closeUnivPickerModal();
        showToast(`희망대학 ${UNIVERSITY_ORDER.length}개교 기준으로 화면을 업데이트했습니다.`);
      });
    }
  }

  function renderDatasetState() {
    document.body.classList.toggle("no-data", !hasDataset());
  }

  // 마지막 조합 → 저장 조합 → 자동 프리셋 순으로 슬롯을 채웁니다.
  function restoreInitialPortfolio() {
    state.savedCombos = loadSavedCombos();
    renderSavedCombos();
    const savedActive = loadActivePortfolio();
    if (savedActive) {
      state.portfolio = savedActive.portfolio;
      state.activePresetId = savedActive.activePresetId;
      const plans = getActivePresets();
      const matched = savedActive.activePresetId && plans.find((p) => p.id === savedActive.activePresetId);
      if (!matched) state.activePresetId = null;
      renderPortfolio();
    } else if (state.savedCombos.length > 0) {
      const latest = state.savedCombos[0];
      ["가", "나", "다"].forEach((g) => {
        state.portfolio[g] = getDeptById(latest.ids[g]);
      });
      state.activePresetId = null;
      renderPortfolio();
    } else {
      const initialPresets = getActivePresets();
      if (initialPresets.length) applyPreset(initialPresets[0].id);
      else renderPortfolio();
    }
  }

  function refreshAllForDataset(keepPortfolio = true) {
    renderDatasetState();
    if (keepPortfolio) {
      ["가", "나", "다"].forEach((g) => {
        const cur = state.portfolio[g];
        state.portfolio[g] = cur ? getDeptById(cur.id) : null;
      });
      if (state.activePresetId) {
        const plans = getActivePresets();
        const preset = plans.find((p) => p.id === state.activePresetId);
        const validPreset =
          preset && ["가", "나", "다"].every((g) => !preset.slotIds[g] || ADMISSION_BY_ID.has(preset.slotIds[g]));
        if (!validPreset) state.activePresetId = null;
      }
    } else {
      state.portfolio = { "가": null, "나": null, "다": null };
      state.activePresetId = null;
    }
    state.savedCombos = loadSavedCombos();
    renderTargetUnivBar();
    renderMetaBindings();
    renderDataValidationBanner();
    renderKpis();
    renderUnivBars();
    renderStrategyGuide();
    renderPortfolio();
    renderAllExplorer();
    renderExcluded();
    renderTop5();
    renderSchedHeaderInfo();
  }

  function restoreUploadedDatasetFromStorage() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_UPLOADED_DATA);
      if (raw) {
        const payload = JSON.parse(raw);
        if (payload && Array.isArray(payload.admitRecords) && payload.admitRecords.length > 0) {
          uploadedFileMeta = { fileName: payload.fileName || "업로드된 분석기" };
          applyRuntimeDataset({ ...payload, isFullPool: false });
          updateUploadedSourceBadge(uploadedFileMeta.fileName);
          return true;
        }
        localStorage.removeItem(STORAGE_KEY_UPLOADED_DATA);
      }
    } catch {
      try {
        localStorage.removeItem(STORAGE_KEY_UPLOADED_DATA);
      } catch {
        // ignore
      }
    }

    // 사용자가 저장해 둔 희망대학 필터가 있으면 복원
    const storedUnivs = loadStoredTargetUnivs();
    if (storedUnivs && storedUnivs.length > 0) {
      setTargetUniversities(storedUnivs);
    }
    return false;
  }

  function bindExcelUploadEvents() {
    const uploadBtn = document.getElementById("btnExcelUpload");
    const uploadInput = document.getElementById("excelUploadInput");
    const resetBtn = document.getElementById("btnResetUploadedData");

    document.getElementById("btnEmptyUpload")?.addEventListener("click", () => uploadBtn?.click());
    document.getElementById("btnMobileExcelUpload")?.addEventListener("click", () => uploadBtn?.click());
    document.getElementById("btnReplaceUploadedData")?.addEventListener("click", () => uploadBtn?.click());
    document.getElementById("btnJumpToFamilyUnlock")?.addEventListener("click", () => {
      document.getElementById("mock")?.scrollIntoView({ behavior: "smooth", block: "start" });
      document.querySelector("#mockUnlockForm input")?.focus({ preventScroll: true });
    });

    const errorBanner = document.getElementById("uploadErrorBanner");
    const errorMsgEl = document.getElementById("uploadErrorMessage");
    document.getElementById("btnCloseUploadError")?.addEventListener("click", () => {
      if (errorBanner) errorBanner.hidden = true;
    });

    if (uploadBtn && uploadInput) {
      uploadBtn.addEventListener("click", () => uploadInput.click());
      uploadInput.addEventListener("change", async (e) => {
        const file = e.target.files && e.target.files[0];
        uploadInput.value = "";
        if (!file) return;
        if (errorBanner) errorBanner.hidden = true;

        const origLabel = uploadBtn.textContent;
        uploadBtn.disabled = true;
        uploadBtn.textContent = "분석 중…";
        showToast("고속성장 엑셀을 브라우저에서 분석하는 중입니다…");

        try {
          await loadSheetJs();
          const buf = await file.arrayBuffer();
          const payload = parseGoseongWorkbook(buf, file.name);
          const isFirstLoad = !hasDataset();
          uploadedFileMeta = { fileName: payload.fileName };
          applyRuntimeDataset({
            ...payload,
            selectedUnivs: isFirstLoad ? loadStoredTargetUnivs() : UNIVERSITY_ORDER
          });
          persistUploadedSelectionCompact();
          updateUploadedSourceBadge(payload.fileName);
          // 첫 업로드는 저장해 둔 조합을 먼저 되살려야 빈 슬롯으로 덮어쓰지 않습니다.
          if (isFirstLoad) restoreInitialPortfolio();
          refreshAllForDataset(true);
          const totalUnivs = getAvailableUniversities().length;
          showToast(
            `${payload.fileName} 반영 완료 (전국 ${totalUnivs}개 대학 로드 · '희망대학 선택'에서 대학 추가 가능)`
          );
        } catch (err) {
          console.error("[EXCEL_UPLOAD]", err);
          const msg = err && err.message ? err.message : "엑셀 파일을 읽는 중 오류가 발생했습니다.";
          if (errorBanner && errorMsgEl) {
            errorMsgEl.textContent = `${msg} 고속성장분석기 원본(.xlsb/.xlsx) 파일인지와 시트 구성을 확인한 뒤 다시 시도해 주세요.`;
            errorBanner.hidden = false;
            errorBanner.scrollIntoView({ behavior: "smooth", block: "nearest" });
          }
          showToast(msg);
        } finally {
          uploadBtn.disabled = false;
          uploadBtn.textContent = origLabel;
        }
      });
    }

    if (resetBtn) {
      resetBtn.addEventListener("click", async () => {
        const ok = await openConfirmModal({
          title: "업로드 데이터 삭제",
          message: "이 브라우저에 저장된 고속성장 분석 데이터와 희망대학 선택을 삭제하시겠습니까? 다시 보려면 엑셀 파일을 재업로드해야 합니다.",
          confirmLabel: "삭제"
        });
        if (!ok) return;
        try {
          localStorage.removeItem(STORAGE_KEY_UPLOADED_DATA);
          localStorage.removeItem(STORAGE_KEY_TARGET_UNIVS);
        } catch {
          // ignore
        }
        uploadedFileMeta = null;
        resetRuntimeDataset();
        updateUploadedSourceBadge(null);
        closeDetailModal();
        refreshAllForDataset(false);
        showToast("이 브라우저에 저장된 분석 데이터를 삭제했습니다.");
      });
    }
  }

  // 데이터를 불러오기 전에는 숨겨진 구역의 메뉴를 누르면 비밀번호 입력란으로 안내합니다.
  function bindLockedNav() {
    document.querySelectorAll(".hero-nav a, .desktop-sticky-nav a, .mob-nav-item").forEach((link) => {
      link.addEventListener("click", (event) => {
        const href = link.getAttribute("href");
        if (hasDataset() || href === "#mock" || href === "#schedule") return;
        event.preventDefault();
        document.getElementById("mock").scrollIntoView({ behavior: "smooth", block: "start" });
        document.querySelector("#mockUnlockForm input")?.focus({ preventScroll: true });
        showToast("가족 비밀번호를 입력하거나 성적 파일을 불러오면 볼 수 있습니다.");
      });
    });
  }

  function init() {
    bindLockedNav();
    restoreUploadedDatasetFromStorage();
    renderDatasetState();
    renderTargetUnivBar();
    renderMetaBindings();
    renderDataValidationBanner();
    window.addEventListener("mock-plans-changed", (event) => {
      mockScenarioPlans = Array.isArray(event.detail) ? event.detail : [];
      if (!ADMISSION_DATA.length) return;
      const scenarioPresets = buildMockScenarioPresets();
      const hasAnySlot = ["가", "나", "다"].some((g) => Boolean(state.portfolio[g]));
      if (
        scenarioPresets.length > 0 &&
        (!hasAnySlot || !state.activePresetId || String(state.activePresetId).startsWith("auto-"))
      ) {
        applyPreset(scenarioPresets[0].id);
      } else {
        renderPortfolio();
        renderTable();
        renderTop5();
      }
    });

    bindEvents();
    bindUnivPickerEvents();
    bindExcelUploadEvents();
    renderKpis();
    renderUnivBars();
    renderStrategyGuide();
    restoreInitialPortfolio();
    renderTop5();
    renderAllExplorer();
    renderExcluded();
    initSchedulePlanner();
    initMobileBottomNav();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
