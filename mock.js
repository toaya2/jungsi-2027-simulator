/* ==========================================================================
   모의지원 기록 (진학사) — 학과별 등수·추합끝·분석수를 날짜별로 기록
   - app.js보다 먼저 로드되고, app.js의 init()이 MockApply.init(...)으로 시작합니다.
   - 계산식과 판정 기준은 「정시모의지원_2027.xlsx」 템플릿과 같습니다.
       내위치 = 추합끝 − 등수 / 판정 = 등수 ÷ 추합끝 (안정 ≤0.8 · 적정 ≤1 · 소신 ≤1.8 · 초과 상향)
       환산등수 = 등수 × (모집인원 × 예상 경쟁률) ÷ 분석수
       버틸 수 있는 경쟁률 = (합격자수 ÷ 모집인원) × (분석수 ÷ 등수)
       필요 충원율 = 등수 ÷ 최초합 예상 인원 − 1
   - 기록은 이 브라우저(localStorage)에만 저장됩니다.
   ========================================================================== */
window.MockApply = (() => {
  "use strict";

  const STORAGE_KEY = "jungsi_2027_mock_apply_v1";
  const GROUPS = ["가", "나", "다"];
  const LEVELS = [
    { max: 0.8, key: "stable", label: "안정" },
    { max: 1, key: "fit", label: "적정" },
    { max: 1.8, key: "bold", label: "소신" },
    { max: Infinity, key: "reach", label: "상향" }
  ];
  const PAST_LABELS = ["Y-1", "Y-2", "Y-3"];
  // 엑셀 템플릿의 '올해 (원서접수)' 6칸과 같은 순서
  const ACTUAL_LABELS = ["1/4", "1/5", "1/6", "마감일 오전", "마감 3시간 전", "최종"];
  const LOG_FIELDS = [["r", "등수"], ["e", "추합끝"], ["n", "분석수"]];

  let deps = null;
  let items = [];
  let date = "";
  let openId = null;
  let view = "input"; // input | trend
  let knownToday = "";

  const $ = (id) => document.getElementById(id);
  const esc = (s) => deps.escapeHtml(s);
  const signed = (v) => (v > 0 ? `+${v}` : v < 0 ? `−${Math.abs(v)}` : "0");
  const shortDate = (iso) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`;
  const makeId = (g, u, m) => `${g}|${u}|${m}`;

  // ---------- 값 검증 ----------
  function toNum(val, { int = false, min = 0, max = 1e6 } = {}) {
    if (val === null || val === undefined || val === "" || typeof val === "boolean") return null;
    const n = Number(val);
    if (!Number.isFinite(n) || n < min || n > max) return null;
    return int ? Math.round(n) : n;
  }
  const toCount = (v) => toNum(v, { int: true, min: 1 });

  function cleanLog(raw) {
    if (!raw || typeof raw !== "object") return null;
    const log = { r: toCount(raw.r), e: toCount(raw.e), n: toCount(raw.n), f: toCount(raw.f) }; // f: 최초합 예상 인원(선택)
    return Object.values(log).every((v) => v === null) ? null : log;
  }

  function sanitize(rawList) {
    if (!Array.isArray(rawList)) return [];
    const seen = new Set();
    const out = [];
    for (const it of rawList) {
      if (!it || typeof it !== "object" || !GROUPS.includes(it.group)) continue;
      const univ = typeof it.univ === "string" ? it.univ.trim() : "";
      const major = typeof it.major === "string" ? it.major.trim() : "";
      const id = makeId(it.group, univ, major);
      if (!univ || !major || seen.has(id)) continue;
      seen.add(id);
      const logs = {};
      Object.entries(it.logs && typeof it.logs === "object" ? it.logs : {}).forEach(([d, l]) => {
        const log = deps.isValidIsoDate(d) ? cleanLog(l) : null;
        if (log) logs[d] = log;
      });
      const nums = (arr, len) => Array.from({ length: len }, (_, i) => toNum(Array.isArray(arr) ? arr[i] : null));
      out.push({
        id, group: it.group, univ, major,
        quota: toCount(it.quota),
        comp: toNum(it.comp),
        rate: toNum(it.rate),
        past: nums(it.past, PAST_LABELS.length),
        actual: nums(it.actual, ACTUAL_LABELS.length),
        logs
      });
    }
    return sortItems(out);
  }

  // 군 순서만 맞추고 군 안에서는 추가한 순서를 유지 (Array.sort는 안정 정렬)
  function sortItems(list) {
    return list.sort((a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group));
  }

  function load() {
    try {
      return sanitize(JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]"));
    } catch {
      return [];
    }
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      deps.showToast("브라우저 저장 공간이 부족하거나 막혀 있어 모의지원 기록을 저장하지 못했습니다.");
    }
  }

  // ---------- 계산 ----------
  const position = (log) => (log && log.r !== null && log.e !== null ? log.e - log.r : null);
  const level = (log) => (position(log) === null ? null : LEVELS.find((l) => log.r / log.e <= l.max));
  const posDates = (item) => Object.keys(item.logs).filter((d) => position(item.logs[d]) !== null).sort();

  function latestBefore(item, iso, inclusive) {
    const ds = posDates(item).filter((d) => (inclusive ? d <= iso : d < iso));
    return ds.length ? ds[ds.length - 1] : null;
  }

  // 예상 경쟁률을 비워 두면 작년(Y-1) 경쟁률을 사용 (엑셀 템플릿과 동일)
  function projection(item, log) {
    const comp = item.comp !== null ? item.comp : item.past[0];
    const applicants = item.quota !== null && comp !== null ? item.quota * comp : null;
    const passers = item.quota !== null ? item.quota * (1 + (item.rate || 0) / 100) : null;
    const rank = log && log.r !== null && log.n !== null && applicants !== null ? (log.r * applicants) / log.n : null;
    return { applicants, passers, rank, margin: rank !== null && passers !== null ? passers - rank : null };
  }

  // 대학별 마감일에 맞춘 실제 경쟁률 칸 이름. 1/6 마감 대학은 셋째 칸(1/6)이 마감일 칸과 겹쳐 숨김(null)
  function actualLabels(univ) {
    const info = UNIV_APPLY_INFO[univ];
    if (!info) return ACTUAL_LABELS;
    const t = getApplyTimes(info.close);
    return ["1/4", "1/5", t.day === "1/6" ? null : "1/6", `${t.day} 오전`, `${t.last} (마지막)`, `${t.final} (최종)`];
  }

  function insightHtml(item, log) {
    const p = projection(item, log);
    const ratio = (v) => `${(Math.round(v * 10) / 10).toFixed(1)} : 1`;
    const line = (name, value, note, cls = "mock-muted") =>
      `<div class="mock-insight-row"><span>${name}</span><strong>${value}</strong><span class="${cls}">${note}</span></div>`;
    const has = (k) => !!log && (log[k] ?? null) !== null;

    let limit;
    if (item.quota === null || item.rate === null || !has("r") || !has("n")) {
      limit = line("버틸 수 있는 경쟁률", "–", "모집인원, 추합률, 등수, 분석수를 적으면 계산됩니다.");
    } else {
      const v = (p.passers / item.quota) * (log.n / log.r);
      const past = item.past.filter((x) => x !== null && x > 0);
      const avg = past.length ? past.reduce((a, b) => a + b, 0) / past.length : null;
      limit = avg === null
        ? line("버틸 수 있는 경쟁률", ratio(v), "과거 경쟁률을 적으면 비교해 드립니다.")
        : line("버틸 수 있는 경쟁률", ratio(v), `과거 ${past.length}년 평균 ${ratio(avg)}보다 ${v >= avg ? "높아 여유 있음" : "낮아 주의"}`, v >= avg ? "mock-pos" : "mock-neg");
    }

    let need;
    if (!has("r") || !has("f")) {
      need = line("필요 충원율", "–", "등수와 최초합 예상 인원을 적으면 계산됩니다.");
    } else {
      const v = Math.max(0, Math.round((log.r / log.f - 1) * 100));
      need = v === 0
        ? line("필요 충원율", "0%", "최초합 예상 범위 안", "mock-pos")
        : item.rate === null
          ? line("필요 충원율", `${v}%`, "추합률을 적으면 비교해 드립니다.")
          : line("필요 충원율", `${v}%`, `입력한 추합률 ${item.rate}%${v <= item.rate ? " 이내" : "를 넘어 주의"}`, v <= item.rate ? "mock-pos" : "mock-neg");
    }
    return `<div class="mock-insight">${limit}${need}</div>`;
  }

  function findRecord(group, univ, major) {
    return [...ALL_ADMIT_POOL, ...ALL_EXCLUDED_POOL].find(
      (r) => r.group === group && r.shortUniv === univ && r.major === major
    );
  }

  // ---------- 화면 조각 ----------
  const levelHtml = (lv) => (lv ? `<span class="mock-level mock-${lv.key}">${lv.label}</span>` : "");

  function sparkHtml(item) {
    const ds = posDates(item);
    if (ds.length < 2) return `<span class="mock-muted">${ds.length ? "기록 1일" : "–"}</span>`;
    const W = 120, H = 32, P = 4;
    const t = ds.map((d) => Date.parse(d));
    const v = ds.map((d) => position(item.logs[d]));
    const lo = Math.min(0, ...v), hi = Math.max(0, ...v);
    const x = (k) => P + ((t[k] - t[0]) / (t[t.length - 1] - t[0])) * (W - P * 2);
    const y = (val) => (hi === lo ? H / 2 : P + ((hi - val) / (hi - lo)) * (H - P * 2));
    const label = ds.map((d, k) => `${shortDate(d)} ${signed(v[k])}`).join(", ");
    const last = v.length - 1;
    return `<svg class="mock-spark" viewBox="0 0 ${W} ${H}" role="img" aria-label="내위치 추이: ${label}"><title>${label}</title>
      <line class="zero" x1="0" x2="${W}" y1="${y(0).toFixed(1)}" y2="${y(0).toFixed(1)}" />
      <polyline points="${v.map((val, k) => `${x(k).toFixed(1)},${y(val).toFixed(1)}`).join(" ")}" />
      <circle cx="${x(last).toFixed(1)}" cy="${y(v[last]).toFixed(1)}" r="3" /></svg>`;
  }

  // 선택 날짜 기준 결과 칸 (입력 중에도 이 칸들만 다시 그려 입력 포커스를 유지)
  function outputs(item) {
    const log = item.logs[date];
    const pos = position(log);
    const prev = latestBefore(item, date, false);
    let posHtml, deltaHtml = `<span class="mock-muted">–</span>`;
    if (pos !== null) {
      posHtml = `<strong class="${pos < 0 ? "mock-neg" : "mock-pos"}">${signed(pos)}</strong>`;
      if (prev) {
        const diff = pos - position(item.logs[prev]);
        deltaHtml = `<span class="${diff > 0 ? "mock-pos" : diff < 0 ? "mock-neg" : "mock-muted"}">${diff > 0 ? "▲" : diff < 0 ? "▼" : ""}${Math.abs(diff)}</span><span class="mock-sub">${shortDate(prev)} 대비</span>`;
      }
    } else {
      posHtml = prev
        ? `<span class="mock-muted">${signed(position(item.logs[prev]))}</span><span class="mock-sub">${shortDate(prev)} 기록</span>`
        : `<span class="mock-muted">–</span>`;
    }
    return { pos: posHtml, delta: deltaHtml, level: levelHtml(level(log)) || `<span class="mock-muted">–</span>`, spark: sparkHtml(item) };
  }

  function projectionHtml(item) {
    const d = latestBefore(item, date, true);
    const p = projection(item, d ? item.logs[d] : null);
    const f = (v) => (v === null ? "–" : String(Math.round(v)));
    return `${insightHtml(item, d ? item.logs[d] : null)}
      <span>합격자수(모집+추합) <strong>${f(p.passers)}</strong></span>
      <span>예상 지원자 <strong>${f(p.applicants)}</strong></span>
      <span>환산등수 <strong>${f(p.rank)}</strong></span>
      <span>환산여유 <strong>${p.margin === null ? "–" : signed(Math.round(p.margin))}</strong></span>
      ${d ? `<span class="mock-sub">${shortDate(d)} 기록 기준</span>` : ""}`;
  }

  function historyHtml(item) {
    const ds = Object.keys(item.logs).sort().reverse();
    if (!ds.length) return `<p class="mock-muted">아직 기록이 없습니다.</p>`;
    const c = (v) => v ?? "–";
    return `<div class="table-scroll"><table class="mock-history"><thead><tr><th>날짜</th><th>등수</th><th>추합끝</th><th>분석수</th><th>최초합</th><th>내위치</th><th>판정</th></tr></thead><tbody>${ds
      .map((d) => {
        const l = item.logs[d], pos = position(l);
        return `<tr><td>${shortDate(d)}</td><td>${c(l.r)}</td><td>${c(l.e)}</td><td>${c(l.n)}</td><td>${c(l.f)}</td><td>${pos === null ? "–" : signed(pos)}</td><td>${levelHtml(level(l)) || "–"}</td></tr>`;
      })
      .join("")}</tbody></table></div>`;
  }

  function detailHtml(item) {
    const field = (label, attr, val, ph = "") =>
      `<label class="mock-field"><span>${label}</span><input type="number" inputmode="decimal" min="0" step="any" ${attr} value="${val === null ? "" : val}" placeholder="${ph}" /></label>`;
    return `<div class="mock-detail">
      <div class="mock-detail-group"><h4>모집 정보</h4><div class="mock-fields">
        ${field("모집(이월포함)", 'data-info="quota"', item.quota)}
        ${field("예상 경쟁률", 'data-info="comp"', item.comp, item.past[0] === null ? "" : `Y-1: ${item.past[0]}`)}
        ${field("추합률(%)", 'data-info="rate"', item.rate)}
        ${field(`최초합 예상 인원 (${shortDate(date)})`, 'data-log="f"', item.logs[date]?.f ?? null)}
      </div></div>
      <div class="mock-detail-group"><h4>과거 경쟁률</h4><div class="mock-fields">${PAST_LABELS.map((l, i) => field(l, `data-past="${i}"`, item.past[i])).join("")}</div></div>
      <div class="mock-detail-group"><h4>올해 실제 경쟁률 (원서접수)</h4><div class="mock-fields">${actualLabels(item.univ).map((l, i) => (l === null && item.actual[i] === null ? "" : field(l || ACTUAL_LABELS[i], `data-actual="${i}"`, item.actual[i]))).join("")}</div></div>
      <div class="mock-projection num" data-out="projection">${projectionHtml(item)}</div>
      <p class="mock-note mock-insight-note">버틸 수 있는 경쟁률은 최종 경쟁률이 이보다 낮으면 합격권이라는 뜻이고, 필요 충원율은 내 차례까지 오려면 필요한 추가합격 비율입니다. 모의지원자와 실제 지원자의 성적 분포가 비슷하다고 본 참고치이며 합격확률이 아닙니다.</p>
      <div class="mock-detail-group"><h4>전체 기록</h4><div class="num" data-out="history">${historyHtml(item)}</div></div>
      <div class="mock-detail-foot"><button type="button" class="btn btn-sm mock-delete" data-act="delete">이 학과 삭제</button></div>
    </div>`;
  }

  function rowHtml(item) {
    const log = item.logs[date] || {};
    const o = outputs(item);
    const open = openId === item.id;
    const rec = findRecord(item.group, item.univ, item.major);
    const tier = rec ? (STATUS_META[rec.status] ? STATUS_META[rec.status].shortLabel : "제외 학과") : "";
    const name = `${item.univ} ${item.major}`;
    return `<tr class="mock-row" data-id="${esc(item.id)}">
      <td class="c-dept"><span class="mock-group">${item.group}군</span><span class="mock-name"><span class="mock-univ">${esc(item.univ)}</span><strong>${esc(item.major)}</strong>${tier ? `<span class="mock-sub">고속성장 ${esc(tier)}</span>` : ""}</span></td>
      ${LOG_FIELDS.map(([k, l]) => `<td class="c-in"><span class="mock-cell-label">${l}</span><input type="number" inputmode="numeric" min="1" step="1" data-log="${k}" value="${log[k] ?? ""}" aria-label="${esc(name)} ${l}" /></td>`).join("")}
      <td class="c-pos num"><span class="mock-cell-label">내위치</span><span data-out="pos">${o.pos}</span></td>
      <td class="c-delta num"><span class="mock-cell-label">직전 대비</span><span data-out="delta">${o.delta}</span></td>
      <td class="c-level"><span class="mock-cell-label">판정</span><span data-out="level">${o.level}</span></td>
      <td class="c-spark" data-out="spark">${o.spark}</td>
      <td class="c-more"><button type="button" class="btn btn-sm" data-act="toggle" aria-expanded="${open}" aria-label="${esc(name)} 상세">${open ? "접기" : "상세"}</button></td>
    </tr>${open ? `<tr class="mock-detail-row" data-id="${esc(item.id)}"><td colspan="9">${detailHtml(item)}</td></tr>` : ""}`;
  }

  // ---------- 추이 보기 ----------
  // 모든 카드가 같은 날짜 축을 쓰도록 전체 학과의 기록 날짜를 모음
  const allDates = () => [...new Set(items.flatMap(posDates))].sort();

  function matrixHtml(ds) {
    const head = ds.map((d) => `<th><button type="button" data-goto="${d}" title="${shortDate(d)} 기록 열기">${shortDate(d)}</button></th>`).join("");
    const body = items.map((it) => {
      const own = posDates(it);
      const total = own.length > 1 ? position(it.logs[own[own.length - 1]]) - position(it.logs[own[0]]) : null;
      return `<tr><th scope="row"><span class="mock-group">${it.group}</span> <span class="mock-univ-inline">${esc(it.univ)}</span> ${esc(it.major)}</th>${ds.map((d) => {
        const log = it.logs[d], pos = position(log);
        return pos === null
          ? `<td class="mock-muted">–</td>`
          : `<td class="mock-${level(log).key}"><strong>${signed(pos)}</strong><span>${log.r}/${log.e}</span></td>`;
      }).join("")}<td class="mock-total">${total === null ? "–" : changeHtml(total)}</td></tr>`;
    }).join("");
    return `<div class="mock-matrix-wrap" id="mockMatrixWrap" tabindex="0" role="region" aria-label="날짜별 내위치 표"><table class="mock-matrix num"><thead><tr><th>학과</th>${head}<th>첫 기록 대비</th></tr></thead><tbody>${body}</tbody></table></div>`;
  }

  const changeHtml = (v) => `<span class="${v > 0 ? "mock-pos" : v < 0 ? "mock-neg" : "mock-muted"}">${v > 0 ? "▲" : v < 0 ? "▼" : ""}${Math.abs(v)}</span>`;

  // 등수 축 눈금: 1·2·5 단위로 3~5개
  function rankTicks(lo, hi) {
    const raw = (hi - lo) / 4 || 1;
    const mag = 10 ** Math.floor(Math.log10(raw));
    const step = Math.max(1, [1, 2, 5, 10].map((k) => k * mag).find((k) => k >= raw));
    const out = [];
    for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) out.push(v);
    return out;
  }

  const CW = 380, CH = 190, PL = 38, PR = 74, PT = 14, PB = 26;

  function chartGeometry(item, ds) {
    const own = posDates(item);
    const vals = own.flatMap((d) => [item.logs[d].r, item.logs[d].e]);
    const pad = Math.max(1, (Math.max(...vals) - Math.min(...vals)) * 0.12);
    const lo = Math.max(0, Math.min(...vals) - pad), hi = Math.max(...vals) + pad;
    const t0 = Date.parse(ds[0]), t1 = Date.parse(ds[ds.length - 1]);
    const x = (d) => (t1 === t0 ? (PL + CW - PR) / 2 : PL + ((Date.parse(d) - t0) / (t1 - t0)) * (CW - PL - PR));
    // 등수는 작을수록 좋으므로 위쪽이 1등
    const y = (v) => PT + ((v - lo) / (hi - lo)) * (CH - PT - PB);
    return { own, lo, hi, x, y };
  }

  function chartHtml(item, ds) {
    const { own, lo, hi, x, y } = chartGeometry(item, ds);
    const n = (v) => v.toFixed(1);
    const line = (k) => own.map((d) => `${n(x(d))},${n(y(item.logs[d][k]))}`).join(" ");
    const last = own[own.length - 1], end = item.logs[last];
    // 끝 라벨이 겹치면 위아래로 벌림
    let yr = y(end.r), ye = y(end.e);
    if (Math.abs(yr - ye) < 15) {
      const mid = Math.min(CH - PB - 8, Math.max(PT + 8, (yr + ye) / 2)), up = yr <= ye ? -1 : 1;
      yr = mid + up * 7.5;
      ye = mid - up * 7.5;
    }
    // 날짜 라벨은 간격이 확보되는 것만 표시 (첫날·마지막 날은 항상)
    const xl = [];
    ds.forEach((d, i) => {
      const px = x(d), isLast = i === ds.length - 1;
      if (i === 0 || isLast || (px - x(xl[xl.length - 1]) >= 36 && x(ds[ds.length - 1]) - px >= 36)) xl.push(d);
    });
    const label = own.map((d) => `${shortDate(d)} 등수 ${item.logs[d].r}, 추합끝 ${item.logs[d].e}`).join("; ");
    return `<svg viewBox="0 0 ${CW} ${CH}" class="mock-chart" tabindex="0" role="img" aria-label="${esc(item.univ)} ${esc(item.major)} 추이. ${label}">
      ${rankTicks(lo, hi).map((v) => `<line class="grid" x1="${PL}" x2="${CW - PR}" y1="${n(y(v))}" y2="${n(y(v))}" /><text class="tick" x="${PL - 6}" y="${n(y(v) + 4)}" text-anchor="end">${v}</text>`).join("")}
      ${xl.map((d) => `<text class="tick" x="${n(x(d))}" y="${CH - 7}" text-anchor="middle">${shortDate(d)}</text>`).join("")}
      <line class="cross" y1="${PT}" y2="${CH - PB}" x1="0" x2="0" visibility="hidden" />
      <polyline class="cut" points="${line("e")}" /><polyline class="mine" points="${line("r")}" />
      ${own.map((d) => `<circle class="cut-dot" cx="${n(x(d))}" cy="${n(y(item.logs[d].e))}" r="3" /><circle class="mine-dot" cx="${n(x(d))}" cy="${n(y(item.logs[d].r))}" r="4" />`).join("")}
      <text class="end" x="${n(x(last) + 9)}" y="${n(yr + 4)}">내 등수 ${end.r}</text>
      <text class="end end-cut" x="${n(x(last) + 9)}" y="${n(ye + 4)}">추합끝 ${end.e}</text>
    </svg><div class="mock-tip num" hidden></div>`;
  }

  function cardHtml(item, ds) {
    const own = posDates(item);
    const head = `<span class="mock-group">${item.group}군</span><span class="mock-name"><span class="mock-univ">${esc(item.univ)}</span><strong>${esc(item.major)}</strong></span>`;
    if (!own.length) return `<article class="mock-card"><header>${head}</header><p class="mock-muted mock-card-empty">아직 등수·추합끝 기록이 없습니다.</p></article>`;
    const log = item.logs[own[own.length - 1]], pos = position(log);
    const total = pos - position(item.logs[own[0]]);
    return `<article class="mock-card" data-id="${esc(item.id)}"><header>${head}<span class="mock-card-now num"><strong>${signed(pos)}</strong>${levelHtml(level(log))}<span class="mock-sub">${
      own.length > 1 ? `${shortDate(own[0])} 대비 ${changeHtml(total)}` : `${shortDate(own[0])} 첫 기록`
    }</span></span></header><div class="mock-chart-wrap">${chartHtml(item, ds)}</div></article>`;
  }

  function renderTrend() {
    const ds = allDates();
    $("mockTrendView").innerHTML = ds.length
      ? `<h3 class="mock-trend-title">날짜별 내위치</h3>
        <p class="mock-note">큰 숫자는 내위치, 작은 숫자는 등수/추합끝입니다. 날짜를 누르면 그날 기록을 고칠 수 있습니다.</p>${matrixHtml(ds)}
        <h3 class="mock-trend-title">학과별 등수와 추합끝</h3>
        <div class="mock-legend"><span><i class="key-mine"></i>내 등수</span><span><i class="key-cut"></i>추합끝</span><span class="mock-muted">위쪽이 앞 등수입니다. 파란 선이 점선보다 위에 있으면 추합 예상선 안쪽입니다.</span></div>
        <div class="mock-cards">${items.map((it) => cardHtml(it, ds)).join("")}</div>`
      : `<div class="mock-empty"><p>아직 추이를 그릴 기록이 없습니다.<br />기록 입력에서 등수와 추합끝을 적으면 날짜별로 쌓입니다.</p></div>`;
    const wrap = $("mockMatrixWrap");
    if (wrap) wrap.scrollLeft = wrap.scrollWidth; // 최근 날짜가 먼저 보이게
  }

  function showTip(svg, d) {
    const item = items.find((it) => it.id === svg.closest(".mock-card").dataset.id);
    const { own, x } = chartGeometry(item, allDates());
    const tip = svg.parentElement.querySelector(".mock-tip");
    const cross = svg.querySelector(".cross");
    if (!own.includes(d)) return;
    const l = item.logs[d];
    svg.dataset.at = d;
    cross.setAttribute("x1", x(d));
    cross.setAttribute("x2", x(d));
    cross.setAttribute("visibility", "visible");
    tip.innerHTML = `<b>${shortDate(d)}</b><span><i class="key-mine"></i><strong>${l.r}</strong> 내 등수</span><span><i class="key-cut"></i><strong>${l.e}</strong> 추합끝</span><span><strong>${signed(position(l))}</strong> 내위치</span>${l.n === null ? "" : `<span><strong>${l.n}</strong> 분석수</span>`}`;
    tip.hidden = false;
    const px = (x(d) / CW) * svg.clientWidth;
    const left = px + 12 + tip.offsetWidth > svg.clientWidth ? px - 12 - tip.offsetWidth : px + 12;
    tip.style.left = `${Math.max(0, left)}px`;
  }

  function hideTip(svg) {
    svg.parentElement.querySelector(".mock-tip").hidden = true;
    svg.querySelector(".cross").setAttribute("visibility", "hidden");
    delete svg.dataset.at;
  }

  function bindTrendEvents() {
    const root = $("mockTrendView");
    const chartOf = (e) => e.target.closest(".mock-chart");
    const ownDates = (svg) => posDates(items.find((it) => it.id === svg.closest(".mock-card").dataset.id));
    const onPoint = (e) => {
      const svg = chartOf(e);
      if (!svg) return;
      const box = svg.getBoundingClientRect();
      const px = ((e.clientX - box.left) / box.width) * CW;
      const { own, x } = chartGeometry(items.find((it) => it.id === svg.closest(".mock-card").dataset.id), allDates());
      showTip(svg, own.reduce((a, b) => (Math.abs(x(b) - px) < Math.abs(x(a) - px) ? b : a)));
    };
    root.addEventListener("pointermove", onPoint);
    root.addEventListener("pointerdown", onPoint);
    root.addEventListener("pointerout", (e) => {
      const svg = chartOf(e);
      if (svg && e.pointerType === "mouse" && !svg.contains(e.relatedTarget)) hideTip(svg);
    });
    root.addEventListener("focusin", (e) => {
      const svg = chartOf(e);
      if (svg && !svg.dataset.at) showTip(svg, ownDates(svg).pop());
    });
    root.addEventListener("focusout", (e) => { const svg = chartOf(e); if (svg) hideTip(svg); });
    root.addEventListener("keydown", (e) => {
      const svg = chartOf(e);
      if (!svg || !["ArrowLeft", "ArrowRight"].includes(e.key)) return;
      e.preventDefault();
      const own = ownDates(svg);
      const at = own.indexOf(svg.dataset.at) + (e.key === "ArrowRight" ? 1 : -1);
      showTip(svg, own[Math.min(own.length - 1, Math.max(0, at))]);
    });
    root.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-goto]");
      if (!btn) return;
      view = "input";
      setDate(btn.dataset.goto);
    });
  }

  // ---------- 렌더링 ----------
  function renderProgress() {
    const done = items.filter((it) => position(it.logs[date]) !== null).length;
    const days = allDates().length;
    const total = days ? `누적 ${days}일치` : "누적 기록 없음";
    $("mockProgress").textContent = !items.length ? "" : view === "trend" ? total : `${shortDate(date)} 입력 ${done} / ${items.length}개 학과 · ${total}`;
  }

  function refreshCombo() {
    if (!deps) return;
    const portfolio = deps.getPortfolio();
    $("mockCombo").innerHTML = `<span class="mock-combo-title">현재 조합</span>` + GROUPS.map((g) => {
      const dept = portfolio[g];
      if (!dept) return `<span class="mock-combo-item"><b>${g}</b><span class="mock-muted">비어 있음</span></span>`;
      const item = items.find((it) => it.id === makeId(g, dept.shortUniv, dept.major));
      const d = item && latestBefore(item, date, true);
      const log = d ? item.logs[d] : null;
      return `<span class="mock-combo-item"><b>${g}</b>${esc(dept.shortUniv)} ${esc(dept.major)} ${
        log ? `<strong class="num">${signed(position(log))}</strong>${levelHtml(level(log))}<span class="mock-sub">${shortDate(d)}</span>` : `<span class="mock-muted">기록 없음</span>`
      }</span>`;
    }).join("");
  }

  function render() {
    if (!deps) return;
    const isTrend = view === "trend";
    document.querySelectorAll("#mockViewTabs .mini-tab").forEach((b) => {
      b.classList.toggle("active", b.dataset.view === view);
      b.setAttribute("aria-pressed", String(b.dataset.view === view));
    });
    ["mockDateCtl", "mockTableWrap", "mockAddForm"].forEach((id) => { $(id).hidden = isTrend; });
    $("mockTrendView").hidden = !isTrend;
    if (isTrend) renderTrend();
    $("mockDateInput").value = date;
    $("mockTableWrap").innerHTML = items.length
      ? `<table class="mock-table"><thead><tr><th>학과</th><th>등수</th><th>추합끝</th><th>분석수</th><th>내위치</th><th>직전 대비</th><th>판정</th><th>추이</th><th></th></tr></thead><tbody>${items.map(rowHtml).join("")}</tbody></table>`
      : `<div class="mock-empty"><p>아직 기록할 학과가 없습니다.<br />현재 조합을 담거나, 엑셀 템플릿을 불러오거나, 아래에서 직접 추가하세요.</p></div>`;
    renderProgress();
    refreshCombo();
    renderSuggestions();
  }

  function renderSuggestions() {
    const g = $("mockAddGroup").value;
    const u = $("mockAddUniv").value.trim();
    const pool = [...ALL_ADMIT_POOL, ...ALL_EXCLUDED_POOL].filter((r) => r.group === g);
    const opts = (vals) => [...new Set(vals)].sort((a, b) => a.localeCompare(b, "ko")).map((v) => `<option value="${esc(v)}"></option>`).join("");
    $("mockUnivList").innerHTML = opts(pool.map((r) => r.shortUniv));
    $("mockMajorList").innerHTML = opts(pool.filter((r) => r.shortUniv === u).map((r) => r.major));
  }

  // ---------- 변경 ----------
  function newItem(group, univ, major) {
    const rec = findRecord(group, univ, major);
    return {
      id: makeId(group, univ, major), group, univ, major,
      quota: rec ? toCount(rec.quota) : null,
      comp: null, rate: null, past: [null, null, null], actual: Array(ACTUAL_LABELS.length).fill(null), logs: {}
    };
  }

  function addDept(group, univ, major) {
    if (items.some((it) => it.id === makeId(group, univ, major))) return false;
    items.push(newItem(group, univ, major));
    sortItems(items);
    return true;
  }

  function setDate(iso) {
    if (!deps.isValidIsoDate(iso)) {
      $("mockDateInput").value = date;
      return;
    }
    date = iso;
    render();
  }

  function shiftDate(days) {
    const [y, m, d] = date.split("-").map(Number);
    const dt = new Date(y, m - 1, d + days);
    setDate(`${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`);
  }

  function onInput(e) {
    const el = e.target;
    const row = el.closest("tr[data-id]");
    const item = row && items.find((it) => it.id === row.dataset.id);
    if (!item) return;

    const isCount = !!el.dataset.log || el.dataset.info === "quota";
    const val = isCount ? toCount(el.value) : toNum(el.value);
    el.classList.toggle("is-invalid", (el.value !== "" || el.validity.badInput) && val === null);

    if (el.dataset.log) {
      const log = cleanLog({ ...item.logs[date], [el.dataset.log]: val });
      if (log) item.logs[date] = log;
      else delete item.logs[date];
      // 등수가 분석수보다 크면 잘못 옮겨 적었을 가능성이 높아 표시만 함
      const n = [...$("mockTableWrap").querySelectorAll('[data-log="n"]')].find((x) => x.closest("tr").dataset.id === item.id);
      const over = !!log && log.r !== null && log.n !== null && log.r > log.n;
      n.classList.toggle("is-suspect", over);
      n.title = over ? "등수가 분석수보다 큽니다. 입력값을 확인하세요." : "";
    } else if (el.dataset.info) item[el.dataset.info] = val;
    else if (el.dataset.past) item.past[Number(el.dataset.past)] = val;
    else if (el.dataset.actual) item.actual[Number(el.dataset.actual)] = val;
    save();

    const out = { ...outputs(item), projection: projectionHtml(item), history: historyHtml(item) };
    $("mockTableWrap").querySelectorAll("tr[data-id]").forEach((tr) => {
      if (tr.dataset.id !== item.id) return;
      tr.querySelectorAll("[data-out]").forEach((cell) => { cell.innerHTML = out[cell.dataset.out]; });
      const comp = tr.querySelector('[data-info="comp"]');
      if (comp) comp.placeholder = item.past[0] === null ? "" : `Y-1: ${item.past[0]}`;
    });
    renderProgress();
    refreshCombo();
  }

  function onClick(e) {
    const btn = e.target.closest("[data-act]");
    if (!btn) return;
    const id = btn.closest("tr[data-id]").dataset.id;
    const item = items.find((it) => it.id === id);
    if (!item) return;
    if (btn.dataset.act === "toggle") {
      openId = openId === id ? null : id;
    } else {
      const cnt = Object.keys(item.logs).length;
      if (!window.confirm(`${item.univ} ${item.major}${cnt ? `의 기록 ${cnt}일치를` : "을(를)"} 삭제할까요? 되돌릴 수 없습니다.`)) return;
      items = items.filter((it) => it.id !== id);
      openId = null;
      save();
    }
    render();
    const again = [...$("mockTableWrap").querySelectorAll("tr.mock-row")].find((tr) => tr.dataset.id === id);
    if (again) again.querySelector('[data-act="toggle"]').focus();
  }

  // ---------- 엑셀 템플릿 불러오기 ----------
  function serialToIso(v) {
    if (typeof v !== "number" || v < 40000 || v > 60000) return null;
    return new Date(Math.round((v - 25569) * 86400000)).toISOString().slice(0, 10);
  }

  function parseTemplate(XLSX, buf) {
    const ws = XLSX.read(new Uint8Array(buf), { type: "array" }).Sheets["모의지원"];
    if (!ws) throw new Error("'모의지원' 시트가 없습니다. 정시모의지원_2027.xlsx 파일을 선택하세요.");
    const m = XLSX.utils.sheet_to_json(ws, { header: "A", raw: true, defval: null, blankrows: true });
    const base = XLSX.utils.decode_range(ws["!ref"]).s.r; // 첫 행 번호 보정
    const row = (n) => m[n - 1 - base] || {};
    const cols = Object.keys(row(4)).map((c) => XLSX.utils.decode_col(c)).sort((a, b) => a - b);
    const at = (n, c) => row(n)[XLSX.utils.encode_col(c)] ?? null;
    const blocks = cols.filter((c) => at(4, c) === "등수" && at(4, c + 1) === "추합끝").map((c) => ({ c, d: serialToIso(at(3, c)) })).filter((b) => b.d);
    const pastCol = cols.find((c) => at(4, c) === "Y-1");
    if (!blocks.length || pastCol === undefined || at(2, 2) !== "대학") throw new Error("모의지원 시트의 구조가 템플릿과 달라 읽을 수 없습니다.");
    const list = [];
    let group = null;
    for (let n = 5; n <= m.length + base; n++) {
      if (GROUPS.includes(at(n, 1))) group = at(n, 1);
      const univ = at(n, 2), major = at(n, 3);
      if (!group || !univ || !major) continue;
      const rate = toNum(at(n, 7));
      // 엑셀의 예상 경쟁률은 기본이 Y-1을 따르는 수식이므로, 같으면 비워 두어 계속 Y-1을 따르게 함
      const comp = at(n, 6) === at(n, pastCol) ? null : at(n, 6);
      const logs = {};
      blocks.forEach(({ c, d }) => {
        const log = cleanLog({ r: at(n, c), e: at(n, c + 1), n: at(n, c + 2) });
        if (log) logs[d] = log;
      });
      list.push({
        group, univ: String(univ), major: String(major),
        quota: at(n, 5), comp, rate: rate === null ? null : Math.round(rate * 1000) / 10,
        past: PAST_LABELS.map((_, i) => at(n, pastCol + i)),
        actual: ACTUAL_LABELS.map((_, i) => at(n, pastCol + PAST_LABELS.length + i)),
        logs
      });
    }
    return sanitize(list);
  }

  // 엑셀에 값이 있는 칸만 덮어쓰고, 엑셀에 없는 기존 기록은 그대로 둠
  function mergeItems(incoming) {
    let logCount = 0;
    incoming.forEach((inc) => {
      addDept(inc.group, inc.univ, inc.major);
      const cur = items.find((it) => it.id === inc.id);
      ["quota", "comp", "rate"].forEach((k) => { if (inc[k] !== null) cur[k] = inc[k]; });
      ["past", "actual"].forEach((k) => inc[k].forEach((v, i) => { if (v !== null) cur[k][i] = v; }));
      Object.entries(inc.logs).forEach(([d, l]) => {
        const merged = { r: null, e: null, n: null, ...cur.logs[d] };
        Object.keys(l).forEach((k) => { if (l[k] !== null) merged[k] = l[k]; });
        cur.logs[d] = merged;
        logCount++;
      });
    });
    return logCount;
  }

  async function onExcel(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    const btn = $("btnMockExcel");
    btn.disabled = true;
    try {
      const XLSX = await deps.loadSheetJs();
      const incoming = parseTemplate(XLSX, await file.arrayBuffer());
      if (!incoming.length) throw new Error("모의지원 시트에 학과가 없습니다.");
      const n = mergeItems(incoming);
      save();
      render();
      deps.showToast(`엑셀에서 학과 ${incoming.length}개, 기록 ${n}건을 불러왔습니다.`);
    } catch (err) {
      console.error("[MOCK_EXCEL]", err);
      deps.showToast(err && err.message ? err.message : "엑셀 파일을 읽지 못했습니다.");
    } finally {
      btn.disabled = false;
    }
  }

  // ---------- 시작 ----------
  function init(d) {
    deps = d;
    items = load();
    date = deps.getTodayLocalStr();
    knownToday = date;

    // 페이지를 켜 둔 채 자정이 지나면 오늘로 이동 (어제 기록에 덮어쓰는 것을 방지)
    const followToday = () => {
      const now = deps.getTodayLocalStr();
      if (now === knownToday) return;
      const wasToday = date === knownToday;
      knownToday = now;
      if (!wasToday) return;
      setDate(now);
      deps.showToast(`날짜가 바뀌어 모의지원 기록을 ${shortDate(now)}로 옮겼습니다.`);
    };
    setInterval(followToday, 30000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) followToday(); });

    bindTrendEvents();
    document.querySelectorAll("#mockViewTabs .mini-tab").forEach((b) => {
      b.addEventListener("click", () => {
        view = b.dataset.view;
        render();
      });
    });
    $("mockTableWrap").addEventListener("input", onInput);
    $("mockTableWrap").addEventListener("click", onClick);
    $("mockDateInput").addEventListener("change", (e) => setDate(e.target.value));
    $("mockPrevDay").addEventListener("click", () => shiftDate(-1));
    $("mockNextDay").addEventListener("click", () => shiftDate(1));
    $("mockToday").addEventListener("click", () => setDate(deps.getTodayLocalStr()));
    $("btnMockExcel").addEventListener("click", () => $("mockExcelInput").click());
    $("mockExcelInput").addEventListener("change", onExcel);
    $("mockAddGroup").addEventListener("change", renderSuggestions);
    $("mockAddUniv").addEventListener("input", renderSuggestions);

    $("btnMockAddCombo").addEventListener("click", () => {
      const depts = Object.values(deps.getPortfolio()).filter(Boolean);
      const added = depts.filter((x) => addDept(x.group, x.shortUniv, x.major)).length;
      if (added) save();
      render();
      deps.showToast(added ? `현재 조합에서 ${added}개 학과를 담았습니다.` : depts.length ? "현재 조합의 학과가 이미 모두 들어 있습니다." : "현재 조합이 비어 있습니다.");
    });

    $("mockAddForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const univ = $("mockAddUniv").value.trim();
      const major = $("mockAddMajor").value.trim();
      if (!univ || !major) return;
      if (!addDept($("mockAddGroup").value, univ, major)) {
        deps.showToast("이미 추가한 학과입니다.");
        return;
      }
      save();
      $("mockAddMajor").value = "";
      render();
      deps.showToast(`${univ} ${major}을(를) 추가했습니다.`);
    });

    render();
  }

  return {
    init,
    render,
    refreshCombo,
    getData: () => items,
    restoreData(raw) {
      items = sanitize(raw);
      openId = null;
      save();
      render();
    }
  };
})();
