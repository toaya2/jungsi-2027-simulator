// 진학사 모의지원 현황: 사용자가 고른 모의지원 엑셀을 브라우저 안에서만 읽어 보여줍니다.
// 저장소에는 등수 같은 개인 기록을 넣지 않습니다. 읽은 값은 이 브라우저(localStorage)에만 남습니다.
(function (root) {
  "use strict";

  const STORAGE_KEY = "jungsi_2027_mock_apply_v1";
  const DATE_COL = 11; // L열부터 날짜별 4칸(등수·추합끝·분석수·내위치)
  const DATE_COUNT = 12;

  const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const text = (v) => String(v ?? "").trim();
  const serialToDate = (v) =>
    num(v) === null ? "" : new Date(Math.round((v - 25569) * 86400000)).toISOString().slice(0, 10);

  function judge(ratio, limits) {
    if (ratio === null) return "";
    const i = limits.findIndex((limit) => ratio <= limit);
    return ["안정", "적정", "소신"][i] || "상향";
  }

  // 각 인자는 시트를 A1부터 읽은 2차원 배열
  function parseMockRows(rows, guideRows = [], planRows = []) {
    const limits = [0.8, 1, 1.8].map((d, i) => num(guideRows[7 + i]?.[2]) ?? d);
    const dates = Array.from({ length: DATE_COUNT }, (_, i) => serialToDate(rows[2]?.[DATE_COL + i * 4]));
    let group = "";
    const depts = [];

    rows.slice(4).forEach((r) => {
      group = text(r[1]) || group;
      const univ = text(r[2]);
      const dept = text(r[3]);
      if (!univ || !dept) return;

      const quota = num(r[5]) ?? num(r[4]);
      const addRate = num(r[7]) ?? 0;
      const compete = num(r[6]);
      const passers = quota === null ? null : quota * (1 + addRate);
      const applicants = quota === null || compete === null ? null : quota * compete;

      const history = [];
      dates.forEach((date, i) => {
        const [rank, last, sample] = [0, 1, 2].map((k) => num(r[DATE_COL + i * 4 + k]));
        if (rank !== null && last !== null) history.push({ date, rank, last, sample, gap: last - rank });
      });

      const latest = history[history.length - 1] || null;
      const prev = history[history.length - 2] || null;
      const converted =
        latest && latest.sample > 0 && applicants !== null ? (latest.rank * applicants) / latest.sample : null;
      const actual = [63, 64, 65, 66, 67, 68].map((c) => num(r[c])).filter((v) => v !== null);

      depts.push({
        group,
        univ,
        dept,
        latest,
        history,
        delta: latest && prev ? latest.gap - prev.gap : null,
        verdict: latest && latest.last > 0 ? judge(latest.rank / latest.last, limits) : "",
        converted,
        spare: converted === null || passers === null ? null : passers - converted,
        lastYear: num(r[60]),
        thisYear: actual.length ? actual[actual.length - 1] : null
      });
    });

    if (!depts.length) throw new Error("모의지원 시트에서 대학·학과를 찾지 못했습니다.");

    const names = new Set(depts.map((d) => `${d.univ} ${d.dept}`));
    const plans = planRows
      .filter((r) => /^시나리오/.test(text(r[1])))
      .map((r) => ({ label: text(r[1]), picks: [2, 3, 4].map((c) => text(r[c])).filter((n) => names.has(n)) }))
      .filter((p) => p.picks.length);

    return { depts, plans };
  }

  // 가족 공유용 암호화: 비밀번호에서 만든 키(PBKDF2)로 AES-GCM 암호화. 비밀번호는 어디에도 저장하지 않는다.
  const SHARE_FILE = "mock.enc.json";
  const ITERATIONS = 600000;
  const toB64 = (bytes) => {
    let s = "";
    new Uint8Array(bytes).forEach((b) => (s += String.fromCharCode(b)));
    return btoa(s);
  };
  const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

  async function deriveKey(password, salt, usage) {
    const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(password.normalize("NFC")), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey(
      { name: "PBKDF2", hash: "SHA-256", salt, iterations: ITERATIONS },
      base,
      { name: "AES-GCM", length: 256 },
      false,
      [usage]
    );
  }

  async function encryptShare(data, password) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveKey(password, salt, "encrypt");
    const sealed = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(JSON.stringify(data)));
    return { v: 1, salt: toB64(salt), iv: toB64(iv), data: toB64(sealed) };
  }

  // 비밀번호가 틀리거나 파일이 바뀌면 예외
  async function decryptShare(file, password) {
    const key = await deriveKey(password, fromB64(file.salt), "decrypt");
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromB64(file.iv) }, key, fromB64(file.data));
    return JSON.parse(new TextDecoder().decode(plain));
  }

  const passwordProblem = (pw) =>
    pw.length < 8 ? "비밀번호는 8자 이상이어야 합니다." : /^\d+$/.test(pw) ? "숫자만으로 된 비밀번호는 쉽게 풀립니다. 글자를 섞어 주세요." : "";

  root.MockApply = { parseMockRows, encryptShare, decryptShare, passwordProblem };
  if (typeof document === "undefined") return;

  const SHEETJS_URL = "https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js";
  const TIER = { 안정: "status-safe", 적정: "status-fit", 소신: "status-bold", 상향: "status-risk" };

  const esc = (v) => String(v).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const fmt = (v) => (v === null ? "–" : String(Math.round(v * 10) / 10));
  const signed = (v) => (v === null ? "–" : `${v > 0 ? "+" : ""}${fmt(v)}`);
  const md = (date) => date.slice(5).replace("-", "/");
  const badge = (verdict) =>
    verdict
      ? `<span class="status-badge is-mock-tier ${TIER[verdict]}" title="진학사 모의지원 ‘등수 ÷ 추합끝’ 기준 판정 (고속성장 환산점수 구간과 별개)">진학사·${verdict}</span>`
      : "<span class=\"mock-empty\">미입력</span>";

  function deptCard(d) {
    const l = d.latest;
    const rows = l
      ? [
          ["등수 / 추합끝", `${fmt(l.rank)} / ${fmt(l.last)}`],
          ["내위치", `${signed(l.gap)}${d.delta === null ? "" : ` (직전 대비 ${signed(d.delta)})`}`],
          ["분석수", fmt(l.sample)],
          ["환산등수 / 여유", `${fmt(d.converted)} / ${signed(d.spare)}`]
        ]
      : [];
    rows.push(["경쟁률 올해 / 작년", `${fmt(d.thisYear)} / ${fmt(d.lastYear)}`]);
    const history =
      d.history.length > 1
        ? `<p class="mock-history">일자별 내위치: ${d.history.map((h) => `${md(h.date)} ${signed(h.gap)}`).join(" · ")}</p>`
        : "";
    return `<article class="mock-card">
      <div class="mock-card-head"><span class="mock-group">${esc(d.group)}군</span>${badge(d.verdict)}</div>
      <h3>${esc(d.univ)} <span>${esc(d.dept)}</span></h3>
      <dl>${rows.map(([k, v]) => `<div><dt>${k}</dt><dd class="num">${v}</dd></div>`).join("")}</dl>
      ${history}
    </article>`;
  }

  let current = null; // 이 기기에서 불러온 파일의 내용 (공유 파일을 만들 때 사용)
  let currentPlans = [];
  root.MockApply.getPlans = () => currentPlans.slice();

  function render(data, shared = false) {
    current = shared ? null : data;
    currentPlans = Array.isArray(data?.plans) ? data.plans : [];
    root.dispatchEvent?.(new CustomEvent("mock-plans-changed", { detail: currentPlans }));
    const body = document.getElementById("mockBody");
    document.getElementById("mockClearBtn").hidden = !data;
    document.getElementById("mockShareForm").hidden = !current;
    if (!data) {
      body.innerHTML = `<p class="mock-empty">모의지원 엑셀(.xlsx)을 불러오면 학과별 등수·내위치·판정이 표시됩니다.</p>`;
      return;
    }
    const byName = new Map(data.depts.map((d) => [`${d.univ} ${d.dept}`, d]));
    const dates = data.depts.map((d) => d.latest?.date).filter(Boolean).sort();
    const plans = data.plans
      .map(
        (p) => `<li><strong>${esc(p.label)}</strong> ${p.picks
          .map((n) => `<span>${esc(n)} ${badge(byName.get(n).verdict)}</span>`)
          .join("")}</li>`
      )
      .join("");
    body.innerHTML = `
      <p class="section-desc">${dates.length ? `${md(dates[dates.length - 1])} 기준 · ` : ""}진학사(안정·적정·소신·상향)는 ‘등수 ÷ 추합끝’ 구분선 기준이며, 아래 고속성장(적정 80%↑ · 예상 50~79% · 소신 20~49%)과 별개 체계입니다.</p>
      <div class="mock-grid">${data.depts.map(deptCard).join("")}</div>
      ${plans ? `<ul class="mock-plans">${plans}</ul>` : ""}`;
  }

  function loadSheetJs() {
    if (root.XLSX) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = SHEETJS_URL;
      s.onload = resolve;
      s.onerror = () => {
        s.remove();
        reject(new Error("엑셀 읽기 도구를 내려받지 못했습니다. 인터넷 연결을 확인하세요."));
      };
      document.head.appendChild(s);
    });
  }

  async function readFile(file) {
    await loadSheetJs();
    const wb = root.XLSX.read(new Uint8Array(await file.arrayBuffer()), { type: "array" });
    const rows = (name) => {
      const ws = wb.Sheets[name];
      if (!ws || !ws["!ref"]) return [];
      const range = root.XLSX.utils.decode_range(ws["!ref"]);
      range.s = { r: 0, c: 0 };
      return root.XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: "", range });
    };
    if (!wb.Sheets["모의지원"]) throw new Error("'모의지원' 시트가 없는 파일입니다.");
    return parseMockRows(rows("모의지원"), rows("사용법"), rows("시나리오"));
  }

  function init() {
    const input = document.getElementById("mockFileInput");
    const error = document.getElementById("mockError");
    document.getElementById("mockUploadBtn").addEventListener("click", () => input.click());
    document.getElementById("mockClearBtn").addEventListener("click", async () => {
      const ok =
        typeof root.JungsiConfirm === "function"
          ? await root.JungsiConfirm({
              title: "모의지원 현황 지우기",
              message: "이 브라우저에 저장된 진학사 모의지원 현황을 지우시겠습니까? 다시 보려면 엑셀을 재업로드하거나 가족 비밀번호를 입력해야 합니다.",
              confirmLabel: "지우기"
            })
          : true;
      if (!ok) return;
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {
        // ignore
      }
      render(null);
    });
    input.addEventListener("change", async () => {
      const file = input.files[0];
      input.value = "";
      if (!file) return;
      error.textContent = "";
      try {
        const data = await readFile(file);
        render(data);
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
        } catch {
          error.textContent = "이 브라우저에 저장하지 못해, 새로고침하면 다시 불러와야 합니다.";
        }
      } catch (err) {
        error.textContent = err.message || "파일을 읽지 못했습니다.";
      }
    });

    try {
      render(JSON.parse(localStorage.getItem(STORAGE_KEY)));
    } catch {
      render(null);
    }
  }

  function initShare() {
    const form = document.getElementById("mockShareForm");
    const message = document.getElementById("mockShareMessage");
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const [first, second] = [...form.querySelectorAll("input")].map((i) => i.value);
      const problem = passwordProblem(first) || (first !== second ? "두 비밀번호가 다릅니다." : "");
      if (problem || !current) {
        message.textContent = problem;
        return;
      }
      message.textContent = "암호화하는 중…";
      let admission = root.AdmissionShare?.export() || null;
      if (!admission && sharedFile) {
        // 이 기기에 분석표가 없으면 이미 올려 둔 공유 파일의 것을 이어 담는다 (빠진 채로 덮어쓰지 않도록)
        try {
          admission = (await decryptShare(sharedFile, first)).admission || null;
        } catch {
          message.textContent = "이 기기에는 분석표가 없습니다. 지금 쓰는 가족 비밀번호를 넣거나, 고속성장 엑셀을 먼저 업로드하세요.";
          return;
        }
      }
      const sealed = await encryptShare({ ...current, admission }, first);
      const link = document.createElement("a");
      link.href = URL.createObjectURL(new Blob([JSON.stringify(sealed)], { type: "application/json" }));
      link.download = SHARE_FILE;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10000);
      form.reset();
      message.textContent = `${SHARE_FILE} 파일을 내려받았습니다. 저장소에 올리면 가족이 볼 수 있습니다.`;
    });
  }

  let sharedFile = null;

  // 저장소에 공유 파일이 있으면 비밀번호 입력란을 보여준다
  async function initUnlock() {
    let file;
    try {
      const res = await fetch(SHARE_FILE, { cache: "no-store" });
      if (!res.ok) return;
      file = await res.json();
      sharedFile = file;
    } catch {
      return;
    }
    const form = document.getElementById("mockUnlockForm");
    const message = document.getElementById("mockUnlockMessage");
    form.hidden = false;
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      message.textContent = "확인하는 중…";
      try {
        const shared = await decryptShare(file, form.querySelector("input").value);
        if (shared.admission) root.AdmissionShare?.apply(shared.admission);
        render(shared, true);
        document.getElementById("mockClearBtn").hidden = true;
        form.reset();
        message.textContent = "";
      } catch {
        message.textContent = "비밀번호가 맞지 않습니다.";
      }
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    init();
    initShare();
    initUnlock();
  });
})(typeof window === "undefined" ? globalThis : window);
