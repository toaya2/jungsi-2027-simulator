(() => {
  "use strict";

  const STORAGE_KEY_SAVED = "jungsi_2027_saved_combos_v5";
  const STORAGE_KEY_SCHED_EVENTS = "jungsi_2027_sched_events_v5";
  const STORAGE_KEY_SCHED_TODOS = "jungsi_2027_sched_todos_v5";
  const MAX_SAVED_COMBOS = 8;
  const DATE_ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
  const VALID_SCHED_CATS = ["suneung", "announce", "register", "personal"];
  const VALID_TODO_CATS = ["발표/등록", "정시/기타"];

  // 구버전 일정 localStorage 키 자동 이관 및 정리
  (function cleanupLegacyStorageKeys() {
    try {
      const keysToRemove = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.includes("_suneunghu_")) keysToRemove.push(k);
      }
      keysToRemove.forEach((k) => {
        if (k.endsWith("_events_v3") && !localStorage.getItem(STORAGE_KEY_SCHED_EVENTS)) {
          localStorage.setItem(STORAGE_KEY_SCHED_EVENTS, localStorage.getItem(k));
        }
        if (k.endsWith("_todos_v3") && !localStorage.getItem(STORAGE_KEY_SCHED_TODOS)) {
          localStorage.setItem(STORAGE_KEY_SCHED_TODOS, localStorage.getItem(k));
        }
        localStorage.removeItem(k);
      });
    } catch {
      // ignore storage access errors
    }
  })();

  const state = {
    portfolio: { "가": null, "나": null, "다": null },
    activePresetId: null,
    top5Group: "가",
    top5Mode: "margin", // margin | rank
    filters: {
      group: "ALL",       // ALL | 가 | 나 | 다 | 수시이월
      univ: "ALL",        // ALL | 고려대 | 서강대 | 성균관대 | 한양대 | 중앙대 | 이화여대
      tier: "ALL",        // ALL | safe | fit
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

  function loadSavedCombos() {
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
    try {
      localStorage.setItem(STORAGE_KEY_SAVED, JSON.stringify(state.savedCombos));
    } catch {
      // ignore storage quota errors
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

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function statusBadgeHtml(dept, compact = false) {
    const label = compact ? dept.shortProbLabel : `${dept.probLabel} · ${dept.status}`;
    return `<span class="status-badge status-${dept.tier}">${escapeHtml(label)}</span>`;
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

  function renderMetaBindings() {
    const map = {
      totalCount: fmtInt(ADMISSION_DATA.length),
      snapshotLabel: DATA_META.snapshotLabel,
      examDate: DATA_META.examDate,
      totalApplicants: fmtInt(DATA_META.totalApplicants)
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
  function showToast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2400);
  }

  // ================= KPI STRIP =================
  function renderKpis() {
    const counts = {
      all: ADMISSION_DATA.length,
      safe: ADMISSION_DATA.filter((d) => d.tier === "safe").length,
      fit: ADMISSION_DATA.filter((d) => d.tier === "fit").length
    };

    const items = [
      { key: "all", label: "분석 대상 (예상↑)", val: counts.all, sub: `${DATA_META.snapshotLabel} 분석표 기준`, tierFilter: "ALL" },
      { key: "safe", label: "적정 구간 · 80%↑", val: counts.safe, sub: "분석표 적정점수 이상", tierFilter: "safe" },
      { key: "fit", label: "예상 구간 · 50~79%", val: counts.fit, sub: "분석표 예상점수 이상", tierFilter: "fit" }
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
  function buildPresetStrategyNote(preset) {
    const parts = ["가", "나", "다"]
      .map((g) => {
        const d = getDeptById(preset.slotIds[g]);
        if (!d) return null;
        return `${g}군 ${d.shortUniv} ${d.major}(${d.shortProbLabel} · 정원 ${d.quotaText} · ${fmtSigned(d.pctMargin, 2, "%p")})`;
      })
      .filter(Boolean);
    return `${preset.subtitle} — ${parts.join(" / ")}`;
  }

  function applyPreset(presetId) {
    const preset = PRESET_PLANS.find((p) => p.id === presetId);
    if (!preset) return;
    ["가", "나", "다"].forEach((g) => {
      const id = preset.slotIds[g];
      state.portfolio[g] = id ? getDeptById(id) : null;
    });
    state.activePresetId = presetId;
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
    wrap.innerHTML = PRESET_PLANS.map(
      (p) => `
      <button type="button" class="preset-btn ${state.activePresetId === p.id ? "active" : ""}" data-preset="${p.id}">
        <span class="preset-tag">${p.code}</span>
        <span>${escapeHtml(p.title)}</span>
      </button>
    `
    ).join("");

    wrap.querySelectorAll(".preset-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        applyPreset(btn.dataset.preset);
        showToast(`${PRESET_PLANS.find((x) => x.id === btn.dataset.preset).code} 포트폴리오를 불러왔습니다.`);
      });
    });

    const noteBanner = document.getElementById("presetNoteBanner");
    const activePreset = PRESET_PLANS.find((p) => p.id === state.activePresetId);
    if (activePreset) {
      noteBanner.style.display = "flex";
      document.getElementById("presetNoteText").textContent = buildPresetStrategyNote(activePreset);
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
                하단 리스트에서 ${key}군 학과를 선택해 조합을 시뮬레이션하세요.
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
                ${statusBadgeHtml(dept, true)}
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
                  <div class="metric-box-label">내 점수 (적정 대비)</div>
                  <div class="metric-box-val">
                    ${vm.scoreText}
                    <span class="${vm.diffClass}" style="font-size:12px;">(${vm.scoreDiffText})</span>
                  </div>
                </div>
                <div>
                  <div class="metric-box-label">누백 여유폭</div>
                  <div class="metric-box-val ${vm.marginClass}">
                    ${vm.pctMarginText}
                  </div>
                </div>
                <div>
                  <div class="metric-box-label">현재 → 적정 누백</div>
                  <div class="metric-box-val" style="font-size:12.5px; font-weight:700;">
                    ${vm.pctRangeText}
                  </div>
                </div>
                <div>
                  <div class="metric-box-label">전국등수 / 전체</div>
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
  }

  function renderDiagnostic() {
    const picked = ["가", "나", "다"].map((g) => state.portfolio[g]).filter(Boolean);
    const panel = document.getElementById("diagnosticPanel");

    if (picked.length === 0) {
      panel.innerHTML = `
        <div class="diag-left">
          <div class="diag-title">포트폴리오 진단 대기 중</div>
          <div class="diag-desc">상단 플랜 A·B·C를 선택하거나 아래 리스트에서 가·나·다군 학과를 담아 조합 안정성을 진단해보세요.</div>
        </div>
      `;
      return;
    }

    const safeCount = picked.filter((d) => d.tier === "safe").length;
    const fitCount = picked.filter((d) => d.tier === "fit").length;
    const avgMargin = picked.reduce((acc, d) => acc + d.pctMargin, 0) / picked.length;
    const hasGyogwa = picked.some((d) => d.isGyogwa);
    const hasEwhaDa = picked.some((d) => d.shortUniv === "이화여대" && d.group === "다");
    const belowLatestList = picked.filter((d) => d.pastStats.belowLatestPass);
    const smallQuotaList = picked.filter((d) => d.quota > 0 && d.quota <= 7);
    const sparsePastList = picked.filter((d) => d.pastStats.isSparsePast);
    const boundaryList = picked.filter((d) => d.isBoundaryMismatch);

    let verdictLabel = "";
    let verdictClass = "";
    let advice = "";

    if (safeCount >= 2) {
      verdictLabel = "초안정 · 이상적 공격-수비 구조";
      verdictClass = "verdict-strong";
      advice = `적정 구간(80%↑ 기준) 안정 카드를 ${safeCount}장 확보했습니다. 남은 ${Math.max(3 - safeCount, 0)}장에서 목표 대학·선호 학과를 노리기에 가장 안정적인 구조입니다.`;
    } else if (safeCount === 1 && fitCount >= 1) {
      verdictLabel = "균형형 · 적정+예상 밸런스";
      verdictClass = "verdict-balanced";
      advice = `적정 구간(80%↑ 기준) 1장으로 안전판을 확보하고 예상 구간(50~79% 기준) 카드를 조합한 균형 전략입니다.`;
    } else if (safeCount === 1) {
      verdictLabel = "안정 카드 확보 · 추가 조합 구성";
      verdictClass = "verdict-strong";
      advice = `적정 구간(80%↑ 기준) 1장이 배치되어 있습니다. 나머지 군에 선호 학과를 추가해 3장 균형을 완성해 보세요.`;
    } else {
      verdictLabel = "예상권 집중 조합 · 안전판 보강 권장";
      verdictClass = "verdict-aggressive";
      advice = `선택한 카드가 모두 예상 구간(50~79% 기준)이며 적정 구간(80%↑) 안전판이 0장입니다. 나군 또는 다군에 적정 구간 카드를 최소 1장 배치하는 것을 권장합니다.`;
    }

    const extraNotes = [];
    if (belowLatestList.length > 0) {
      extraNotes.push(
        `직전 25.11 합격권 대비 내 누백 불리: ${belowLatestList
          .map((d) => `${d.shortUniv} ${d.major}(내 ${d.myPct.toFixed(2)}% vs 작년 ${d.pastStats.latestPass.toFixed(2)}%)`)
          .join(", ")}`
      );
    }
    if (smallQuotaList.length > 0) {
      extraNotes.push(
        `정원 7명 이하 소수 학과(입결 변동 주의): ${smallQuotaList
          .map((d) => `${d.shortUniv} ${d.major}(${d.quotaText})`)
          .join(", ")}`
      );
    }
    if (sparsePastList.length > 0) {
      extraNotes.push(
        `과거 입결 2년 이하 신설·변동 학과 포함: ${sparsePastList
          .map((d) => `${d.shortUniv} ${d.major}`)
          .join(", ")}`
      );
    }
    if (boundaryList.length > 0) {
      extraNotes.push(
        `경계보정 학과(${boundaryList.map((d) => `${d.shortUniv} ${d.major}`).join(", ")})는 환산점수 기준 예상 구간으로 판정됨`
      );
    }
    if (hasGyogwa) extraNotes.push("고려대 [교과] 실질 내신(196.00점) 반영 기준 확인 필요");
    if (hasEwhaDa) extraNotes.push("이화여대 다군 포함(원서 마감 직전 경쟁률·충원 변수 점검 권장)");

    panel.innerHTML = `
      <div class="diag-left">
        <div class="diag-title">
          <span>실시간 조합 진단 (${picked.length}/3장 선택)</span>
          <span class="diag-verdict-badge ${verdictClass}">${verdictLabel}</span>
        </div>
        <div class="diag-desc">
          ${advice}
          ${extraNotes.length ? `<div style="margin-top:4px; font-size:12px; color:#1d4ed8;">• ${extraNotes.join(" · ")}</div>` : ""}
        </div>
      </div>
      <div class="diag-stats num">
        <div class="diag-stat">
          <span class="diag-stat-label">적정 구간 (80%↑)</span>
          <span class="diag-stat-val" style="color:#15803d;">${safeCount}장</span>
        </div>
        <div class="diag-stat">
          <span class="diag-stat-label">예상 구간 (50~79%)</span>
          <span class="diag-stat-val" style="color:#047857;">${fitCount}장</span>
        </div>
        <div class="diag-stat">
          <span class="diag-stat-label">평균 누백 여유폭</span>
          <span class="diag-stat-val ${avgMargin >= 0 ? "val-pos" : "val-neg"}">${fmtSigned(avgMargin, 2, "%p")}</span>
        </div>
      </div>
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
    const isRankMode = state.top5Mode === "rank";

    const titleEl = document.getElementById("top5Title");
    const descEl = document.getElementById("top5Desc");
    if (titleEl && descEl) {
      if (isRankMode) {
        titleEl.textContent = "군별 반영비율 유리 최상위 Top 5";
        descEl.innerHTML = "같은 수능 성적 기준 <code>전체누백·전국등수</code>가 가장 높게 나오는 학과";
      } else {
        titleEl.textContent = "군별 적정선 여유폭 최상위 Top 5";
        descEl.innerHTML = "분석표 기준 <code>적정 구간 우선 · 적정누백 - 현재누백</code> 여유폭 순위";
      }
    }

    const rows = ADMISSION_DATA.filter((d) => d.group === group && d.tier !== "excluded")
      .sort((a, b) =>
        isRankMode
          ? a.myPct - b.myPct || a.rank - b.rank || b.pctMargin - a.pctMargin
          : a.tierRank - b.tierRank || b.pctMargin - a.pctMargin
      )
      .slice(0, 5);

    const listEl = document.getElementById("top5List");
    listEl.innerHTML = rows
      .map((d, idx) => {
        const vm = buildDeptVm(d);
        const isAdded = vm.isSelected;
        const rightPrimary = isRankMode ? `전국 ${fmtInt(d.rank)}등` : fmtSigned(d.pctMargin, 2, "%p");
        const rightSecondary = isRankMode ? `상위 ${d.myPct.toFixed(3)}%` : `${d.myPct.toFixed(2)}% → ${d.pctProper.toFixed(2)}%`;
        const rightClass = isRankMode ? "val-pos" : vm.marginClass;
        const subText = isRankMode
          ? `${d.shortProbLabel} · 정원 ${escapeHtml(d.quotaText)} · 여유폭 ${fmtSigned(d.pctMargin, 2, "%p")}`
          : `${d.shortProbLabel} · 정원 ${escapeHtml(d.quotaText)} · 내 점수 ${d.myScore.toFixed(2)} (${fmtSigned(d.scoreDiffProper, 2)})`;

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
    const wrap = document.getElementById("univBars");
    wrap.innerHTML = UNIVERSITY_ORDER.map((u) => {
      const list = ADMISSION_DATA.filter((d) => d.shortUniv === u);
      const total = list.length;
      const cSafe = list.filter((d) => d.tier === "safe").length;
      const cFit = list.filter((d) => d.tier === "fit").length;

      const p = (n) => (total ? ((n / total) * 100).toFixed(2) : "0");

      return `
        <div class="univ-bar-row" data-filter-univ="${u}" title="${u} 모집단위만 보기">
          <div class="univ-bar-head">
            <span class="univ-bar-name">${u} <span class="num" style="font-weight:600; color:var(--text-muted); font-size:12px;">(${total}개)</span></span>
            <div class="univ-bar-counts num">
              <span style="color:#14532d; font-weight:700;">80%↑ ${cSafe}</span>
              <span style="color:#047857; font-weight:600;">50~79% ${cFit}</span>
            </div>
          </div>
          <div class="stacked-track">
            ${cSafe ? `<div class="seg-safe" style="width:${p(cSafe)}%"></div>` : ""}
            ${cFit ? `<div class="seg-fit" style="width:${p(cFit)}%"></div>` : ""}
          </div>
        </div>
      `;
    }).join("");

    wrap.querySelectorAll("[data-filter-univ]").forEach((row) => {
      row.addEventListener("click", () => {
        state.filters.univ = row.dataset.filterUniv;
        state.filters.group = "ALL";
        state.filters.tier = "ALL";
        renderAllExplorer();
        document.getElementById("explorer").scrollIntoView({ behavior: "smooth", block: "start" });
      });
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

    const byGroup = (g) => ADMISSION_DATA.filter((d) => d.group === g);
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

    const gaSafe = gaList.filter((d) => d.tier === "safe");
    const naSafe = naList.filter((d) => d.tier === "safe");
    const daSafe = daList.filter((d) => d.tier === "safe");
    const daFit = daList.filter((d) => d.tier === "fit");
    const kuList = ADMISSION_DATA.filter((d) => d.shortUniv === "고려대");
    const sguNaList = naList.filter((d) => d.shortUniv === "서강대");

    guideGrid.innerHTML = `
      <div class="guide-box">
        <h4><span class="group-pill group-가">가군</span> 공격·상향 카드 활용 (${gaList.length}개)</h4>
        <p>
          적정 구간 <strong>${gaSafe.length}개</strong> · 예상 구간 <strong>${gaList.length - gaSafe.length}개</strong>로 구성되어 있습니다.
          ${kuList.length ? `고려대 ${kuList.length}개(${kuList.filter((d) => d.isGyogwa).length === kuList.length ? "전원 [교과] 예상 구간" : "가군 배치"})와 ` : ""}
          대형 모집단위(${escapeHtml(fmtTopSample(gaList, 3))})가 포진해 있어, 나·다군에 적정 구간 안전판을 둔 뒤 상향 카드로 활용하기 좋습니다.
        </p>
      </div>
      <div class="guide-box">
        <h4><span class="group-pill group-나">나군</span> 핵심 안정 마지노선 (${naList.length}개)</h4>
        <p>
          전체 중 가장 많은 <strong>적정 구간 ${naSafe.length}개</strong>(예상 구간 ${naList.length - naSafe.length}개)가 집중되어 있습니다.
          대표 대형 적정 학과(${escapeHtml(fmtTopSample(naSafe, 3))})와 ${sguNaList.length ? `서강대 ${sguNaList.length}개 모집단위` : "주요 학과"}가 몰려 있어 안정 확보의 중심축 역할을 합니다.
        </p>
      </div>
      <div class="guide-box">
        <h4><span class="group-pill group-다">다군</span> 추합 변수 &amp; 든든한 보험 (${daList.length}개)</h4>
        <p>
          ${
            daSafe.length > 0
              ? `<strong>${escapeHtml(daSafe.map((d) => `${d.shortUniv} ${d.major}(${d.quotaText})`).join(", "))}</strong> 등 적정 구간 <strong>${daSafe.length}개</strong>가 확보되어 있습니다.`
              : `다군에는 예상 구간 ${daFit.length}개가 배치되어 있습니다.`
          }
          예상 구간 ${daFit.length}개(${escapeHtml(fmtTopSample(daFit, 3))})를 조합해 나군 안정 카드와 균형을 맞출 수 있습니다.
        </p>
      </div>
    `;

    const smallQuotaList = ADMISSION_DATA.filter((d) => d.group !== "수시이월" && d.quota > 0 && d.quota <= 7);
    const openMajorList = ADMISSION_DATA.filter((d) => /통합선발|자유전공|인터칼리지/.test(d.major));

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
        return `
          <button type="button" class="group-tab ${state.filters.group === g.key ? "active" : ""}" data-group-tab="${g.key}">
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
      { key: "ALL", label: "전체" },
      { key: "safe", label: "적정 구간 (80%↑)" },
      { key: "fit", label: "예상 구간 (50~79%)" }
    ];
    const statusChipsEl = document.getElementById("statusFilterChips");
    statusChipsEl.innerHTML =
      `<span class="chip-group-label">분석 구간</span>` +
      tierOptions
        .map(
          (t) => `
        <button type="button" class="filter-chip ${state.filters.tier === t.key ? "active" : ""}" data-tier-chip="${t.key}">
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
        case "margin-desc":
          return b.pctMargin - a.pctMargin || a.tierRank - b.tierRank;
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
    document.getElementById("tableCountInfo").innerHTML =
      `표시 중: <strong class="num">${rows.length}</strong>개 모집단위 ` +
      `(적정 구간 <strong class="num" style="color:#14532d;">${safeCnt}</strong> · 예상 구간 <strong class="num" style="color:#047857;">${fitCnt}</strong>)`;

    if (rows.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="8" class="empty-state">
            조건에 맞는 모집단위가 없습니다. 검색어나 필터를 초기화해 보세요.
          </td>
        </tr>
      `;
      if (mobileList) {
        mobileList.innerHTML = `
          <div class="empty-state">
            조건에 맞는 모집단위가 없습니다.<br />검색어나 필터를 초기화해 보세요.
          </div>
        `;
      }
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
                </div>
              </div>
            </td>
            <td>${statusBadgeHtml(d, true)}</td>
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
              <div class="margin-val ${vm.marginClass}">${vm.pctMarginText}</div>
              <div class="margin-sub">${vm.pctRangeText}</div>
            </td>
            <td class="right num quota-cell">
              <div><span class="quota-real">정원 ${escapeHtml(d.quotaText)}</span></div>
              <div class="rank-sub">전국 ${vm.rankRatioText}</div>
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
                ${statusBadgeHtml(d, true)}
              </div>

              <div class="mob-card-title-row">
                <h3 class="mob-card-major">${escapeHtml(d.major)}</h3>
                ${d.isGyogwa ? `<span class="tag-gyogwa">교과(${d.naesin.toFixed(0)})</span>` : ""}
                ${vm.boundaryBadgeHtml}
                ${vm.pastWarnBadgeHtml}
              </div>

              <div class="mob-card-metrics num">
                <div class="mob-metric">
                  <span class="mob-metric-label">내 점수 (적정대비)</span>
                  <span class="mob-metric-val">
                    ${vm.scoreText}
                    <small class="${vm.diffClass}">${vm.scoreDiffText}</small>
                  </span>
                </div>
                <div class="mob-metric">
                  <span class="mob-metric-label">누백 여유폭</span>
                  <span class="mob-metric-val ${vm.marginClass}">${vm.pctMarginText}</span>
                </div>
                <div class="mob-metric">
                  <span class="mob-metric-label">적정 / 예상선</span>
                  <span class="mob-metric-val">${d.cutProper.toFixed(1)} <small style="color:var(--text-muted);">/ ${d.cutExpected.toFixed(1)}</small></span>
                </div>
              </div>

              <div class="mob-card-foot">
                <span class="mob-card-rank num"><strong>정원 ${escapeHtml(d.quotaText)}</strong> · 전국 ${fmtInt(d.rank)}등 · ${vm.pctRangeText}</span>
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
        card.addEventListener("click", () => openDetailModal(card.dataset.rowId));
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
      tr.addEventListener("click", () => openDetailModal(tr.dataset.rowId));
    });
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
    const pastSummaryText =
      ps.validYears > 0
        ? `내 누백(${dept.myPct.toFixed(2)}%) 기준 · 최근 <strong>${ps.validYears}개년</strong> 중 <strong>${ps.passWithinCount}회</strong> 합격권 이내 · <strong>${ps.top70WithinCount}회</strong> 상위 70% 이내`
        : "최근 5개년 비교 가능한 과거 입시결과가 없습니다.";

    document.getElementById("modalBody").innerHTML = `
      <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
        <div style="display:flex; align-items:center; flex-wrap:wrap; gap:6px;">
          ${statusBadgeHtml(dept, false)}
          ${vm.boundaryBadgeHtml}
          ${vm.pastWarnBadgeHtml}
        </div>
        <span class="num" style="font-size:13px; color:var(--text-secondary);">
          누백 여유폭:
          <strong class="${vm.marginClass}" style="font-size:15px;">
            ${fmtSigned(dept.pctMargin, 3, "%p")}
          </strong>
        </span>
      </div>

      ${renderCutGaugeHtml(dept, true)}

      <div class="modal-grid num">
        <div class="modal-kv">
          <div class="modal-kv-label">수능 환산점수</div>
          <div class="modal-kv-val">${dept.suneung.toFixed(2)}</div>
        </div>
        <div class="modal-kv">
          <div class="modal-kv-label">${naesinLabel}</div>
          <div class="modal-kv-val">${dept.naesin.toFixed(2)}</div>
          <div class="modal-kv-sub">${naesinSub}</div>
        </div>
        <div class="modal-kv">
          <div class="modal-kv-label">총점 (수능+내신)</div>
          <div class="modal-kv-val" style="color:var(--accent);">${vm.scoreText}</div>
        </div>
        <div class="modal-kv">
          <div class="modal-kv-label">내 전체 누적백분위</div>
          <div class="modal-kv-val">${dept.myPct.toFixed(3)}%</div>
          <div class="modal-kv-sub">반영비율 유불리 ${ADMISSION_DATA.length}개 중 ${dept.advantageRank}위</div>
        </div>
        <div class="modal-kv">
          <div class="modal-kv-label">전국등수 / 전체 응시자</div>
          <div class="modal-kv-val" style="font-size:14px;">${vm.rankRatioText}</div>
          <div class="modal-kv-sub">동점제외 누백 기준 등수</div>
        </div>
        <div class="modal-kv">
          <div class="modal-kv-label">모집정원</div>
          <div class="modal-kv-val" style="color:var(--text-primary);">${escapeHtml(dept.quotaText)}</div>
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
          dept.isBoundaryMismatch
            ? `<div class="footnote-alert">※ 경계보정 안내: 환산점수(${dept.myScore.toFixed(2)})가 적정선(${dept.cutProper.toFixed(2)})에 미세하게 미달해 <strong>예상 구간</strong>으로 판정되었으나, 0.01% 단위 누백 테이블의 동점자 평균 보정으로 누백 차이가 양수(${fmtSigned(dept.pctMargin, 3, "%p")})로 표기됩니다.</div>`
            : ""
        }
        <div>※ 산출 기준: <strong>전체누백</strong>은 문·이과 전체(${fmtInt(DATA_META.totalApplicants)}명) 가중평균의 동점 포함·제외 평균값이며, <strong>전국등수</strong>는 동점제외 누백 기준이라 <code>누백 × 전체인원</code>과 소폭 차이가 날 수 있습니다. 최종 구간 판정은 환산점수 비교 기준입니다.</div>
      </div>
    `;

    document.getElementById("modalFoot").innerHTML = `
      <span style="font-size:12px; color:var(--text-muted);">${escapeHtml(DATA_META.snapshotLabel)} 분석표 · 전체 응시자 ${fmtInt(DATA_META.totalApplicants)}명 기준 (구간 분류 참고치)</span>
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
  }

  function closeDetailModal() {
    state.modalDeptId = null;
    document.getElementById("detailModal").classList.remove("open");
  }

  // ================= EVENT BINDING & BOOT =================
  function bindEvents() {
    document.getElementById("btnClearPortfolio").addEventListener("click", () => {
      state.portfolio = { "가": null, "나": null, "다": null };
      state.activePresetId = null;
      renderPortfolio();
      renderTable();
      renderTop5();
      showToast("가·나·다군 원서 슬롯을 모두 비웠습니다.");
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
      renderSavedCombos();
      showToast("현재 원서 조합을 브라우저에 저장했습니다.");
    });

    document.querySelectorAll("#top5Tabs .mini-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("#top5Tabs .mini-tab").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        state.top5Group = btn.dataset.group;
        renderTop5();
      });
    });

    document.querySelectorAll("#top5ModeTabs .mini-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("#top5ModeTabs .mini-tab").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        state.top5Mode = btn.dataset.mode;
        renderTop5();
      });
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

    // 로컬 저장 데이터(조합·일정·To-Do) JSON 백업/복원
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
          scheduleEvents: schedState.events,
          scheduleTodos: schedState.todos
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
        showToast("저장된 조합·일정·할 일을 JSON 파일로 백업했습니다.");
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
              state.savedCombos = sanitizeSavedCombos(parsed.savedCombos);
              persistSavedCombos();
              renderSavedCombos();
              restoredParts++;
            }
            if (Array.isArray(parsed.scheduleEvents)) {
              const validEvents = sanitizeScheduleEvents(parsed.scheduleEvents);
              if (validEvents.length > 0) {
                schedState.events = validEvents;
                saveJsonStorage(STORAGE_KEY_SCHED_EVENTS, schedState.events);
                restoredParts++;
              }
            }
            if (Array.isArray(parsed.scheduleTodos)) {
              const validTodos = sanitizeScheduleTodos(parsed.scheduleTodos);
              schedState.todos = validTodos;
              saveJsonStorage(STORAGE_KEY_SCHED_TODOS, schedState.todos);
              restoredParts++;
            }

            if (restoredParts === 0) {
              showToast("복원할 수 있는 유효한 백업 항목이 없습니다.");
              return;
            }
            renderSchedHeaderInfo();
            if (schedState.viewMode === "calendar") renderSchedCalendar();
            else renderSchedTimeline();
            renderSchedSelectedPanel();
            renderSchedTodos();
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

    document.getElementById("btnCloseModal").addEventListener("click", closeDetailModal);
    document.getElementById("detailModal").addEventListener("click", (e) => {
      if (e.target.id === "detailModal") closeDetailModal();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (state.modalDeptId) closeDetailModal();
        closeSchedModal();
      }
    });
  }

  // =========================================================================
  // SCHEDULE & TO-DO PLANNER MODULE (수능 후 일정 & 정시 To-Do)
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

  function sanitizeScheduleTodos(rawList) {
    if (!Array.isArray(rawList)) return [];
    const seen = new Set();
    const cleaned = [];
    for (const t of rawList) {
      if (!t || typeof t !== "object") continue;
      const id = typeof t.id === "string" && t.id.trim() ? t.id.trim() : "";
      const text = typeof t.text === "string" ? t.text.trim() : "";
      if (!id || seen.has(id) || !text) continue;
      const category = VALID_TODO_CATS.includes(t.category) ? t.category : "정시/기타";
      const dueDate = isValidIsoDate(t.dueDate) ? t.dueDate : "";
      seen.add(id);
      cleaned.push({
        id,
        text,
        category,
        dueDate,
        done: Boolean(t.done)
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
    todoStatusFilter: "all", // all | active | done
    todoCatFilter: "all",
    events: loadValidatedStorage(STORAGE_KEY_SCHED_EVENTS, sanitizeScheduleEvents, SCHEDULE_DEFAULT_EVENTS),
    todos: loadValidatedStorage(STORAGE_KEY_SCHED_TODOS, sanitizeScheduleTodos, SCHEDULE_DEFAULT_TODOS)
  };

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
    renderSchedTodos();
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
    const sub = document.getElementById("schedTodaySubtitle");
    if (sub) {
      sub.innerHTML =
        `일정 기준일(오늘): <strong>${fmtKoreanDate(schedState.todayStr)}</strong> · ` +
        `입시 데이터 기준일: <strong class="num">${escapeHtml(DATA_META.snapshotLabel)}</strong>`;
    }
    const todayBtn = document.getElementById("schedTodayBtn");
    if (todayBtn) {
      todayBtn.textContent = `오늘 (${fmtShortDate(schedState.todayStr)})`;
    }

    const ddayWrap = document.getElementById("schedDdayBadges");
    if (!ddayWrap) return;
    ddayWrap.innerHTML = SCHEDULE_MILESTONES.map(
      (m) => `
      <button type="button" class="sched-dday-chip tone-${m.tone}" data-sched-jump="${m.date}" title="${m.date}로 이동">
        <span>${escapeHtml(m.label)}</span>
        <span class="sched-dday-val num">${calcSchedDday(m.date)}</span>
      </button>
    `
    ).join("");

    ddayWrap.querySelectorAll("[data-sched-jump]").forEach((btn) => {
      btn.addEventListener("click", () => jumpToSchedDate(btn.dataset.schedJump));
    });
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
      timeBtn.classList.remove("active");
      monthNav.style.display = "flex";
      calWrap.style.display = "block";
      timeWrap.style.display = "none";
      helper.textContent = "날짜 클릭 시 상세 일정 및 연계 할 일 확인";
      renderSchedCalendar();
    } else {
      timeBtn.classList.add("active");
      calBtn.classList.remove("active");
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
      cell.addEventListener("click", () => selectSchedDate(cell.dataset.schedDate));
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
      row.addEventListener("click", () => selectSchedDate(row.dataset.tlDate));
    });
  }

  function selectSchedDate(dateStr) {
    schedState.selectedDate = dateStr;
    if (schedState.viewMode === "calendar") renderSchedCalendar();
    else renderSchedTimeline();
    renderSchedSelectedPanel();
  }

  function renderSchedSelectedPanel() {
    const { selectedDate, events, todos } = schedState;
    document.getElementById("schedSelectedDateTitle").textContent = `${fmtKoreanDate(selectedDate)} (${calcSchedDday(selectedDate)})`;

    const container = document.getElementById("schedSelectedDateBody");
    const dayEvents = events.filter((ev) => ev.date === selectedDate);
    const dayTodos = todos.filter((t) => t.dueDate === selectedDate);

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

    if (dayTodos.length > 0) {
      html += `
        <div class="sched-linked-todos">
          <div class="sched-linked-title">이 날짜의 연계 To-Do (${dayTodos.length}건)</div>
          ${dayTodos
            .map(
              (t) => `
            <label class="sched-linked-row ${t.done ? "done" : ""}">
              <input type="checkbox" ${t.done ? "checked" : ""} data-toggle-todo="${t.id}" />
              <span>${escapeHtml(t.text)}</span>
            </label>
          `
            )
            .join("")}
        </div>
      `;
    }

    container.innerHTML = html;

    container.querySelectorAll("[data-del-event]").forEach((btn) => {
      btn.addEventListener("click", () => {
        schedState.events = schedState.events.filter((e) => e.id !== btn.dataset.delEvent);
        saveJsonStorage(STORAGE_KEY_SCHED_EVENTS, schedState.events);
        if (schedState.viewMode === "calendar") renderSchedCalendar();
        else renderSchedTimeline();
        renderSchedSelectedPanel();
        showToast("일정이 삭제되었습니다.");
      });
    });

    container.querySelectorAll("[data-toggle-todo]").forEach((chk) => {
      chk.addEventListener("change", () => toggleSchedTodo(chk.dataset.toggleTodo));
    });
  }

  function renderSchedTodos() {
    const { todos, todoStatusFilter, todoCatFilter, todayStr } = schedState;
    const total = todos.length;
    const completed = todos.filter((t) => t.done).length;
    const pct = total === 0 ? 0 : Math.round((completed / total) * 100);

    document.getElementById("schedTodoStatsBadge").textContent = `${completed} / ${total} 완료`;
    document.getElementById("schedTodoPercent").textContent = `${pct}%`;
    document.getElementById("schedTodoProgressBar").style.width = `${pct}%`;

    const filtered = todos.filter((t) => {
      if (todoStatusFilter === "active" && t.done) return false;
      if (todoStatusFilter === "done" && !t.done) return false;
      if (todoCatFilter !== "all" && t.category !== todoCatFilter) return false;
      return true;
    });

    const listEl = document.getElementById("schedTodoList");
    if (filtered.length === 0) {
      listEl.innerHTML = `<div class="sched-detail-empty" style="padding:18px 10px; font-size:12px;">조건에 맞는 할 일이 없습니다.</div>`;
      return;
    }

    const renderTodoItem = (todo) => {
      const isPastDue = Boolean(todo.dueDate) && todo.dueDate < todayStr;
      return `
        <div class="sched-todo-item ${todo.done ? "done" : ""}">
          <input type="checkbox" ${todo.done ? "checked" : ""} data-todo-toggle="${escapeHtml(todo.id)}" aria-label="완료 체크" />
          <div class="sched-todo-content">
            <div class="sched-todo-tags">
              <span class="sched-todo-cat-pill">${escapeHtml(todo.category)}</span>
              ${todo.dueDate ? `<button type="button" class="sched-todo-date-btn num" data-todo-jump="${todo.dueDate}" title="해당 날짜로 이동">📅 ${fmtShortDate(todo.dueDate)}</button>` : ""}
              ${isPastDue && !todo.done ? `<span class="sched-overdue-pill">기한 경과</span>` : ""}
            </div>
            <p class="sched-todo-text">${escapeHtml(todo.text)}</p>
          </div>
          <button type="button" class="sched-todo-del" data-todo-del="${escapeHtml(todo.id)}" title="삭제" aria-label="할 일 삭제">×</button>
        </div>
      `;
    };

    const upcomingTodos = filtered.filter((t) => !t.dueDate || t.dueDate >= todayStr);
    const pastTodos = filtered.filter((t) => Boolean(t.dueDate) && t.dueDate < todayStr);

    let html = "";
    if (upcomingTodos.length > 0) {
      html += upcomingTodos.map(renderTodoItem).join("");
    }
    if (pastTodos.length > 0) {
      const uncheckedPast = pastTodos.filter((t) => !t.done).length;
      const summaryLabel =
        uncheckedPast > 0
          ? `지난 기한 할 일 (${pastTodos.length}건 · 미완료 ${uncheckedPast}건)`
          : `지난 기한 할 일 (${pastTodos.length}건 · 모두 완료)`;
      html += `
        <details class="sched-past-details" ${upcomingTodos.length === 0 ? "open" : ""}>
          <summary class="sched-past-summary">${summaryLabel}</summary>
          <div class="sched-past-body">
            ${pastTodos.map(renderTodoItem).join("")}
          </div>
        </details>
      `;
    }

    listEl.innerHTML = html;

    listEl.querySelectorAll("[data-todo-toggle]").forEach((chk) => {
      chk.addEventListener("change", () => toggleSchedTodo(chk.dataset.todoToggle));
    });

    listEl.querySelectorAll("[data-todo-jump]").forEach((btn) => {
      btn.addEventListener("click", () => jumpToSchedDate(btn.dataset.todoJump));
    });

    listEl.querySelectorAll("[data-todo-del]").forEach((btn) => {
      btn.addEventListener("click", () => {
        schedState.todos = schedState.todos.filter((t) => t.id !== btn.dataset.todoDel);
        saveJsonStorage(STORAGE_KEY_SCHED_TODOS, schedState.todos);
        renderSchedTodos();
        renderSchedSelectedPanel();
        showToast("할 일이 삭제되었습니다.");
      });
    });
  }

  function toggleSchedTodo(id) {
    schedState.todos = schedState.todos.map((t) => (t.id === id ? { ...t, done: !t.done } : t));
    saveJsonStorage(STORAGE_KEY_SCHED_TODOS, schedState.todos);
    renderSchedTodos();
    renderSchedSelectedPanel();
  }

  function openSchedModal() {
    document.getElementById("schedEventDateInput").value = schedState.selectedDate;
    document.getElementById("schedEventModal").classList.add("open");
  }

  function closeSchedModal() {
    const modal = document.getElementById("schedEventModal");
    if (modal) modal.classList.remove("open");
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

    document.getElementById("schedAddTodoForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const input = document.getElementById("schedTodoInput");
      const text = input.value.trim();
      if (!text) return;
      const category = document.getElementById("schedTodoCat").value;
      const dueDate = document.getElementById("schedTodoDue").value || "";

      schedState.todos.unshift({
        id: "todo-" + Date.now(),
        text,
        category,
        dueDate,
        done: false
      });
      saveJsonStorage(STORAGE_KEY_SCHED_TODOS, schedState.todos);
      input.value = "";
      document.getElementById("schedTodoDue").value = "";
      renderSchedTodos();
      renderSchedSelectedPanel();
      showToast("새 할 일이 추가되었습니다.");
    });

    document.querySelectorAll("#schedTodoStatusTabs .sched-status-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        schedState.todoStatusFilter = btn.dataset.status;
        document.querySelectorAll("#schedTodoStatusTabs .sched-status-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        renderSchedTodos();
      });
    });

    document.querySelectorAll("#schedTodoCatTabs .filter-chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        schedState.todoCatFilter = btn.dataset.todocat;
        document.querySelectorAll("#schedTodoCatTabs .filter-chip").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        renderSchedTodos();
      });
    });

    document.getElementById("schedResetTodoBtn").addEventListener("click", () => {
      schedState.todos = JSON.parse(JSON.stringify(SCHEDULE_DEFAULT_TODOS));
      saveJsonStorage(STORAGE_KEY_SCHED_TODOS, schedState.todos);
      renderSchedTodos();
      renderSchedSelectedPanel();
      showToast("수능후 시트 기반 초기 To-Do 목록으로 복원되었습니다.");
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
    renderSchedTodos();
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
    const nav = document.getElementById("mobileBottomNav");
    if (!nav) return;
    const links = Array.from(nav.querySelectorAll(".mob-nav-item"));
    const sections = links
      .map((a) => document.getElementById(a.dataset.section))
      .filter(Boolean);

    const setActive = (id) => {
      links.forEach((a) => a.classList.toggle("active", a.dataset.section === id));
    };

    links.forEach((a) => {
      a.addEventListener("click", () => setActive(a.dataset.section));
    });

    let ticking = false;
    const updateActiveOnScroll = () => {
      ticking = false;
      const anchorY = window.innerHeight * 0.32;
      let currentId = sections[0]?.id;
      for (const sec of sections) {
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

  function init() {
    renderMetaBindings();
    bindEvents();
    renderKpis();
    renderUnivBars();
    renderStrategyGuide();
    applyPreset("plan-a");
    renderAllExplorer();
    initSchedulePlanner();
    initMobileBottomNav();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
