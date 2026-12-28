// 2027학년도 정시 입시분석표 데이터 (명시적 필드 객체 구조 + 런타임 스키마 검증)
const DATA_META = {
  snapshotDate: "2026-12-20",
  snapshotLabel: "2026.12.20",
  examDate: "2026.11.19",
  sourceLabel: "실채점 입시분석표 (구간 분류 기준)",
  // 누백·전국등수 산출 기준 인원 = 분석표의 수학 응시자 합계(이과[미적·기하+과탐] 56,787명 + 문과 409,490명).
  // 수능 전체 채점 인원(국어 기준 485,024명)과 다르므로 화면에는 "누백 기준 인원"으로 표기합니다.
  totalApplicants: 466277,
  pctBaseSci: 56787,
  pctBaseLib: 409490,
  suneungTakers: 485024
};

const TOTAL_APPLICANTS = DATA_META.totalApplicants;
const VALID_GROUPS = ["가", "나", "다", "수시이월"];
const PAST_YEARS = ["2511", "2411", "2311", "2211", "2111"];
// 과거 합격권 누백 가중치 (최근 연도 우선). 분석표의 예상누백을 5개년 합격권 누백으로 로그 회귀했을 때의
// 계수 비율(≈0.27·0.24·0.21·0.12·0.21)을 합 1로 맞춘 값 — "분석표가 과거를 보는 비중"에 가까운 참고 가중치입니다.
const PAST_YEAR_WEIGHTS = [0.26, 0.23, 0.2, 0.11, 0.2];

// 결측 연도는 제외하고 남은 가중치로 재정규화한 가중 기하평균 (누백은 비율 척도라 기하평균 사용)
function weightedGeoMean(values, weights) {
  let wSum = 0;
  let logSum = 0;
  values.forEach((v, i) => {
    if (typeof v === "number" && v > 0) {
      wSum += weights[i];
      logSum += weights[i] * Math.log(v);
    }
  });
  return wSum > 0 ? Math.exp(logSum / wSum) : null;
}

const STATUS_META = {
  "적정점수 이상": {
    tier: "safe",
    rank: 1,
    probLabel: "적정 구간 (80%↑ 기준)",
    shortLabel: "적정 구간 (80%↑)",
    colorName: "진한 녹색",
    description: "분석표 적정 지원선 이상 · 보수적 안정 참고 구간"
  },
  "예상점수 이상": {
    tier: "fit",
    rank: 2,
    probLabel: "예상 구간 (50~79% 기준)",
    shortLabel: "예상 구간 (50~79%)",
    colorName: "연한 녹색",
    description: "분석표 예상 지원선 이상 ~ 적정 미만 · 중심 참고 구간"
  },
  "소신점수 이상": {
    tier: "bold",
    rank: 3,
    probLabel: "소신 구간 (20~49% 기준)",
    shortLabel: "소신 구간 (20~49%)",
    colorName: "노란색",
    description: "분석표 소신 지원선 이상 ~ 예상 미만 · 상향 지원 참고 구간"
  }
};

// 모집단위 데이터는 저장소에 넣지 않습니다. 환산점수·누백·등수·구간이 모두 개인 성적에서 계산된 값이라,
// 사용자가 앱에서 자신의 .xlsb를 불러오면 브라우저(localStorage)에만 저장됩니다. 여기에 실제 값을 커밋하지 마세요.
const RAW_ADMISSION_RECORDS = [];

// 분석 대상에서 빠진 모집단위 (소신점수 미만 · 결격 제외) — 업로드한 파일에서 채워집니다.
const RAW_EXCLUDED_RECORDS = [];

// =========================================================================
// 추정 합격확률 (분석표 지원선 기반 역산)
// 분석표 정의: 적정점수=합격률 80%, 예상점수=50%, 소신점수=20%인 환산점수.
// → 세 지원선에 표준정규 z값(+0.8416 / 0 / −0.8416)을 대응시키고, 그 사이는 환산점수 기준 선형 보간,
//   바깥은 가장 가까운 구간의 기울기로 연장한 뒤 Φ(z)로 확률화합니다(위·아래 폭이 다른 분포 허용).
// 판정 근거(환산점수)와 같은 축을 쓰므로 적정 구간은 항상 80% 이상, 예상 구간은 50~80%로 표시됩니다.
// =========================================================================
const PROB_Z80 = 0.8416212335729143; // Φ⁻¹(0.80)
const PROB_DISPLAY_MIN = 0.01;
const PROB_DISPLAY_MAX = 0.99;

function normalCdf(z) {
  // Abramowitz–Stegun 7.1.26 근사 (오차 < 1.5e-7)
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const erf =
    1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return z >= 0 ? 0.5 * (1 + erf) : 0.5 * (1 - erf);
}

function deriveStatusFromScore({ myScore, cutProper, cutExpected, cutBold }) {
  if (myScore >= cutProper) return "적정점수 이상";
  if (myScore >= cutExpected) return "예상점수 이상";
  if (myScore >= cutBold) return "소신점수 이상";
  return "소신점수 미만";
}

// 내림 표기: 구간 라벨(80%↑ · 50~79% · 20~49%)과 경계에서 어긋나지 않도록 (예: 49.7% → 49%)
// 1e-4는 normalCdf 근사 오차(< 1.5e-7) 보정: 소신선과 같은 점수가 19%로 내려가지 않게 합니다.
function fmtProb(p) {
  if (typeof p !== "number" || !Number.isFinite(p)) return "-";
  if (p >= PROB_DISPLAY_MAX) return "99%↑";
  if (p <= PROB_DISPLAY_MIN) return "1%↓";
  return `${Math.floor(p * 100 + 1e-4)}%`;
}

function estimatePassProbability({ myScore, cutProper, cutExpected, cutBold }) {
  const spanUpper = cutProper - cutExpected;
  const spanLower = cutExpected - cutBold;
  if (!(spanUpper > 0) || !(spanLower > 0)) return null;
  const diff = myScore - cutExpected;
  const z = diff >= 0 ? (diff / spanUpper) * PROB_Z80 : (diff / spanLower) * PROB_Z80;
  return { z: Number(z.toFixed(4)), prob: normalCdf(z) };
}

// 데이터 무결성·스키마·중복 ID·점수선 순서·원본 구간 일치 검증 및 정규화
function buildValidatedAdmissionData(records) {
  const seenIds = new Set();
  const warnings = [];
  const valid = [];
  let statusMismatchCount = 0;
  let cutOrderErrorCount = 0;

  if (!Array.isArray(records)) {
    warnings.push("RAW_ADMISSION_RECORDS가 배열이 아닙니다.");
    return {
      data: valid,
      warnings,
      report: {
        totalChecked: 0,
        validCount: 0,
        warningCount: warnings.length,
        statusMismatchCount: 0,
        cutOrderErrorCount: 0,
        warnings
      }
    };
  }

  records.forEach((rec, index) => {
    if (!rec || typeof rec !== "object") {
      warnings.push(`Row #${index + 1}: 유효하지 않은 객체입니다.`);
      return;
    }

    const id = typeof rec.id === "string" ? rec.id.trim() : "";
    if (!id) {
      warnings.push(`Row #${index + 1}: id 누락으로 제외됨`);
      return;
    }
    if (seenIds.has(id)) {
      warnings.push(`Row #${index + 1}: 중복 id(${id}) 발견으로 제외됨`);
      return;
    }
    if (!VALID_GROUPS.includes(rec.group)) {
      warnings.push(`Row #${index + 1}(${id}): 허용되지 않은 모집군(${rec.group})`);
      return;
    }
    const meta = STATUS_META[rec.status];
    if (!meta) {
      warnings.push(`Row #${index + 1}(${id}): 허용되지 않은 분석 구간(${rec.status})`);
      return;
    }

    const numFields = [
      "suneung", "naesin", "myScore", "myPct", "rank",
      "cutProper", "cutExpected", "cutBold",
      "pctProper", "pctExpected", "pctBold", "quota"
    ];
    for (const key of numFields) {
      if (typeof rec[key] !== "number" || !Number.isFinite(rec[key])) {
        warnings.push(`Row #${index + 1}(${id}): 숫자 필드(${key}) 오류`);
        return;
      }
    }

    const normalizePast = (arr) =>
      Array.isArray(arr) && arr.length === PAST_YEARS.length
        ? arr.map((v) => (typeof v === "number" && Number.isFinite(v) ? v : null))
        : PAST_YEARS.map(() => null);

    seenIds.add(id);

    const scoreDiffProper = Number((rec.myScore - rec.cutProper).toFixed(2));
    const scoreDiffExpected = Number((rec.myScore - rec.cutExpected).toFixed(2));
    const scoreDiffBold = Number((rec.myScore - rec.cutBold).toFixed(2));
    const pctMargin = Number((rec.pctProper - rec.myPct).toFixed(3));
    // 상대 여유폭: 누백은 비율 척도라(분석표 지원선 폭도 누백의 배수로 형성) 차이(%p)보다 비율이 학과 간 비교에 적합
    // 예: 적정누백 3.0% · 내 누백 2.4% → +25% (적정선보다 상대적으로 25% 더 상위)
    const pctMarginRel = rec.myPct > 0 ? Number((rec.pctProper / rec.myPct - 1).toFixed(4)) : 0;
    const quotaText = rec.group === "수시이월" ? "수시이월 (0명)" : `${rec.quota}명`;

    // 원본 .xlsb 판정 기준(환산점수) vs 누백 표기(동점평균·0.01% 단위) 경계 불일치 여부
    const isBoundaryMismatch =
      (scoreDiffProper >= 0 && pctMargin < 0) ||
      (scoreDiffProper < 0 && pctMargin >= 0);

    // 만점 체계 차이를 보정한 정규화 지원선 위치 (예상선=0.0, 적정선=1.0, 적정 초과 > 1.0)
    const spanExpProp = Math.max(rec.cutProper - rec.cutExpected, 0.5);
    const spanBoldExp = Math.max(rec.cutExpected - rec.cutBold, 0.5);
    let normalizedCutPos;
    if (rec.myScore >= rec.cutProper) {
      normalizedCutPos = 1 + (rec.myScore - rec.cutProper) / spanExpProp;
    } else if (rec.myScore >= rec.cutExpected) {
      normalizedCutPos = (rec.myScore - rec.cutExpected) / spanExpProp;
    } else {
      normalizedCutPos = -(rec.cutExpected - rec.myScore) / spanBoldExp;
    }
    normalizedCutPos = Number(normalizedCutPos.toFixed(4));

    // 최근 5개년 과거 입시결과 대비 내 누백 교차 검증
    const normPastPass = normalizePast(rec.pastPass);
    const normPast70 = normalizePast(rec.past70);
    const validPass = normPastPass.filter((v) => v !== null);
    const valid70 = normPast70.filter((v) => v !== null);
    const latestPass = normPastPass[0];
    const weightedPass = weightedGeoMean(normPastPass, PAST_YEAR_WEIGHTS);
    const pastStats = {
      weightedPass: weightedPass === null ? null : Number(weightedPass.toFixed(3)),
      withinWeightedPass: weightedPass !== null && rec.myPct <= weightedPass,
      validYears: validPass.length,
      passWithinCount: validPass.filter((v) => rec.myPct <= v).length,
      valid70Years: valid70.length,
      top70WithinCount: valid70.filter((v) => rec.myPct <= v).length,
      latestPass,
      belowLatestPass: latestPass !== null && rec.myPct > latestPass,
      isSparsePast: validPass.length <= 2
    };

    // 점수선 순서(적정 > 예상 > 소신) 및 환산점수 재계산 구간 vs 원본 status 대조
    const hasCutOrderError = !(rec.cutProper > rec.cutExpected && rec.cutExpected > rec.cutBold);
    const derivedStatus = deriveStatusFromScore(rec);
    const hasStatusMismatch = !hasCutOrderError && derivedStatus !== rec.status;
    if (hasCutOrderError) {
      cutOrderErrorCount++;
      warnings.push(
        `Row #${index + 1}(${id}): 지원선 순서 오류(적정 ${rec.cutProper} / 예상 ${rec.cutExpected} / 소신 ${rec.cutBold})`
      );
    }
    if (hasStatusMismatch) {
      statusMismatchCount++;
      warnings.push(
        `Row #${index + 1}(${id}): 구간 라벨 불일치(원본 '${rec.status}' ≠ 점수 기준 '${derivedStatus}', 점수 ${rec.myScore})`
      );
    }

    const probEst = hasCutOrderError ? null : estimatePassProbability(rec);

    const isGyogwa = String(rec.major || "").includes("[교과]");
    const naesinKind = isGyogwa && rec.naesin > 0 ? "gyogwa" : rec.naesin > 0 ? "base" : "none";

    valid.push({
      id,
      univ: String(rec.univ || "").trim(),
      shortUniv: String(rec.shortUniv || "").trim(),
      univType: String(rec.univType || "").trim(),
      major: String(rec.major || "").trim(),
      group: rec.group,
      status: rec.status,
      derivedStatus,
      hasCutOrderError,
      hasStatusMismatch,
      tier: meta.tier,
      tierRank: meta.rank,
      probLabel: meta.probLabel,
      shortProbLabel: meta.shortLabel,
      colorName: meta.colorName,
      suneung: rec.suneung,
      naesin: rec.naesin,
      naesinKind,
      myScore: rec.myScore,
      myPct: rec.myPct,
      rank: rec.rank,
      advantageRank: 1,
      totalApplicants: DATA_META.totalApplicants,
      quota: rec.quota,
      quotaText,
      cutProper: rec.cutProper,
      cutExpected: rec.cutExpected,
      cutBold: rec.cutBold,
      pctProper: rec.pctProper,
      pctExpected: rec.pctExpected,
      pctBold: rec.pctBold,
      scoreDiffProper,
      scoreDiffExpected,
      scoreDiffBold,
      pctMargin,
      pctMarginRel,
      passProb: probEst ? probEst.prob : null,
      passZ: probEst ? probEst.z : null,
      isBoundaryMismatch,
      normalizedCutPos,
      pastPass: normPastPass,
      past70: normPast70,
      pastStats,
      isGyogwa,
      sourceLabel: `${DATA_META.snapshotLabel} ${DATA_META.sourceLabel}`
    });
  });

  // 전체 모집단위 중 반영비율 유불리 순위(내 전체누백 오름차순 · 동점 공동순위)
  const byAdvantage = valid.slice().sort((a, b) => a.myPct - b.myPct || a.rank - b.rank);
  byAdvantage.forEach((item, idx) => {
    if (idx > 0 && item.myPct === byAdvantage[idx - 1].myPct && item.rank === byAdvantage[idx - 1].rank) {
      item.advantageRank = byAdvantage[idx - 1].advantageRank;
    } else {
      item.advantageRank = idx + 1;
    }
  });

  if (warnings.length > 0) {
    console.warn("[DATA_VALIDATION]", warnings);
  }
  const report = {
    totalChecked: records.length,
    validCount: valid.length,
    warningCount: warnings.length,
    statusMismatchCount,
    cutOrderErrorCount,
    warnings: warnings.slice()
  };
  return { data: valid, warnings, report };
}

const DEFAULT_DATA_META = { ...DATA_META };

function buildExcludedData(rawExcluded) {
  return (Array.isArray(rawExcluded) ? rawExcluded : [])
    .map((r) => {
      const est = estimatePassProbability(r);
      return {
        ...r,
        quotaText: r.group === "수시이월" ? "이월" : `${r.quota}명`,
        gapToBold: Number((r.cutBold - r.myScore).toFixed(2)),
        passProb: est ? est.prob : null
      };
    })
    .sort((a, b) => (b.passProb ?? -1) - (a.passProb ?? -1) || a.gapToBold - b.gapToBold);
}

let _builtAdmission = buildValidatedAdmissionData(RAW_ADMISSION_RECORDS);
let ADMISSION_DATA = _builtAdmission.data;
let DATA_VALIDATION_WARNINGS = _builtAdmission.warnings;
let DATA_VALIDATION_REPORT = _builtAdmission.report;

// 제외 학과 참고 목록 (소신점수 미만 · 결격) — 추정 합격확률 높은 순
let EXCLUDED_DATA = buildExcludedData(typeof RAW_EXCLUDED_RECORDS === "undefined" ? [] : RAW_EXCLUDED_RECORDS);

const DEFAULT_UNIVERSITY_ORDER = ["고려대", "서강대", "성균관대", "한양대", "이화여대"];
const KNOWN_UNIV_PRIORITY = [
  "서울대", "연세대", "고려대", "서강대", "성균관대", "한양대",
  "중앙대", "경희대", "한국외대", "서울시립대", "이화여대",
  "건국대", "동국대", "홍익대", "숙명여대", "국민대", "숭실대", "세종대", "단국대",
  "아주대", "인하대", "부산대", "경북대", "전남대", "충남대", "서울교대", "경인교대"
];

let UNIVERSITY_ORDER = DEFAULT_UNIVERSITY_ORDER.slice();
let ALL_ADMIT_POOL = RAW_ADMISSION_RECORDS.slice();
let ALL_EXCLUDED_POOL = (typeof RAW_EXCLUDED_RECORDS === "undefined" ? [] : RAW_EXCLUDED_RECORDS).slice();
let IS_FULL_POOL_UPLOADED = false;

// 빠른 O(1) 조회용 ID 맵
let ADMISSION_BY_ID = new Map(ADMISSION_DATA.map((d) => [d.id, d]));

function getAvailableUniversities() {
  const map = new Map();
  const touch = (r) => {
    const key = r.shortUniv;
    if (!key) return null;
    if (!map.has(key)) {
      map.set(key, { shortUniv: key, univ: r.univ || key, safe: 0, fit: 0, bold: 0, excluded: 0, totalAdmit: 0 });
    }
    return map.get(key);
  };
  ALL_ADMIT_POOL.forEach((r) => {
    const it = touch(r);
    if (!it) return;
    if (r.status === "적정점수 이상") it.safe++;
    else if (r.status === "예상점수 이상") it.fit++;
    else if (r.status === "소신점수 이상") it.bold++;
    it.totalAdmit++;
  });
  ALL_EXCLUDED_POOL.forEach((r) => {
    const it = touch(r);
    if (it) it.excluded++;
  });

  const prio = (u) => {
    const idx = KNOWN_UNIV_PRIORITY.indexOf(u);
    return idx >= 0 ? idx : 9999;
  };
  return Array.from(map.values()).sort(
    (a, b) => prio(a.shortUniv) - prio(b.shortUniv) || a.shortUniv.localeCompare(b.shortUniv, "ko")
  );
}

function setTargetUniversities(shortUnivList) {
  const avail = getAvailableUniversities();
  const availSet = new Set(avail.map((u) => u.shortUniv));
  const wanted = Array.isArray(shortUnivList)
    ? shortUnivList.filter((u, i, arr) => availSet.has(u) && arr.indexOf(u) === i)
    : [];

  let selected = wanted;
  if (selected.length === 0) {
    const viable = avail.filter((u) => u.totalAdmit > 0);
    selected = (viable.length ? viable : avail).slice(0, 6).map((u) => u.shortUniv);
  }
  const selectedSet = new Set(selected);
  UNIVERSITY_ORDER = avail.filter((u) => selectedSet.has(u.shortUniv)).map((u) => u.shortUniv);

  const filteredAdmit = ALL_ADMIT_POOL.filter((r) => selectedSet.has(r.shortUniv));
  const filteredExcl = ALL_EXCLUDED_POOL.filter((r) => selectedSet.has(r.shortUniv));

  _builtAdmission = buildValidatedAdmissionData(filteredAdmit);
  ADMISSION_DATA = _builtAdmission.data;
  DATA_VALIDATION_WARNINGS = _builtAdmission.warnings;
  DATA_VALIDATION_REPORT = _builtAdmission.report;
  EXCLUDED_DATA = buildExcludedData(filteredExcl);
  ADMISSION_BY_ID = new Map(ADMISSION_DATA.map((d) => [d.id, d]));
  return DATA_VALIDATION_REPORT;
}

// 런타임 데이터 교체 (브라우저 내 .xlsb 업로드용) 및 기본 스냅샷 복원
function applyRuntimeDataset({
  admitRecords,
  excludedRecords,
  snapshotDate,
  snapshotLabel,
  totalApplicants,
  selectedUnivs,
  isFullPool
}) {
  Object.assign(DATA_META, DEFAULT_DATA_META, {
    snapshotDate: snapshotDate || DEFAULT_DATA_META.snapshotDate,
    snapshotLabel: snapshotLabel || DEFAULT_DATA_META.snapshotLabel,
    totalApplicants:
      typeof totalApplicants === "number" && Number.isFinite(totalApplicants) && totalApplicants > 0
        ? totalApplicants
        : DEFAULT_DATA_META.totalApplicants
  });
  ALL_ADMIT_POOL = Array.isArray(admitRecords) ? admitRecords.slice() : [];
  ALL_EXCLUDED_POOL = Array.isArray(excludedRecords) ? excludedRecords.slice() : [];
  IS_FULL_POOL_UPLOADED = Boolean(isFullPool);

  let nextSelected = Array.isArray(selectedUnivs) && selectedUnivs.length ? selectedUnivs : null;
  if (!nextSelected) {
    const availSet = new Set(getAvailableUniversities().filter((u) => u.totalAdmit > 0).map((u) => u.shortUniv));
    const defaultsPresent = DEFAULT_UNIVERSITY_ORDER.filter((u) => availSet.has(u));
    nextSelected = defaultsPresent.length > 0 ? defaultsPresent : null;
  }
  return setTargetUniversities(nextSelected);
}

function resetRuntimeDataset() {
  Object.assign(DATA_META, DEFAULT_DATA_META);
  ALL_ADMIT_POOL = RAW_ADMISSION_RECORDS.slice();
  ALL_EXCLUDED_POOL = (typeof RAW_EXCLUDED_RECORDS === "undefined" ? [] : RAW_EXCLUDED_RECORDS).slice();
  IS_FULL_POOL_UPLOADED = false;
  return setTargetUniversities(DEFAULT_UNIVERSITY_ORDER);
}

// 추천 포트폴리오 프리셋. 특정 학과 ID를 고정해 두면 개인의 지원 전략이 드러나므로 비워 두고,
// 불러온 데이터에서 app.js의 getActivePresets()가 자동으로 구성합니다.
const PRESET_PLANS = [];

// (UNIVERSITY_ORDER는 상단에서 동적 관리)

// =========================================================================
// 2026 수능 후 정시 일정 기본 데이터
// =========================================================================
// 대학별 원서접수·등록 마감과 탐구 변환표준점수(변표) 공개 현황 (2026-12-28 확인)
// - 고려대·서강대·성균관대·한양대 일정: 각 대학 2027학년도 정시 모집요강 / 이화여대·중앙대: 기사와 입시정보 사이트
// - 경쟁률 공개는 교육부 발표(2026-12-22)에 따라 모든 대학이 마감 3시간 전(마지막 중간), 다음 날 09시(최종)
const UNIV_APPLY_INFO = {
  "고려대": { close: "2027-01-06T18:00", reg: "2/12 14시", extra: "1차 2/15 10시", extraNote: "2차 2/16 10시 · 3차 2/16 17시 · 4차 2/17 10시", conv: { date: "2026-12-22", note: "사·과탐 통합" }, url: "https://oku.korea.ac.kr/oku/" },
  "이화여대": { close: "2027-01-06T17:00", reg: "2/12 16시", extra: "입학처 확인", unofficial: true, conv: { date: "2026-12-14", note: "사·과탐 분리" }, url: "https://admission.ewha.ac.kr/" },
  "서강대": { close: "2027-01-07T18:00", reg: "2/12 16시", extra: "2/18", extraNote: "시각은 입학처 확인", conv: { date: "2026-12-24", note: "입학처 공지" }, url: "https://admission.sogang.ac.kr/" },
  "성균관대": { close: "2027-01-07T18:00", reg: "2/12 16시", extra: "2/18 22시", conv: { date: "2026-12-28", note: "사·과탐 통합(나군 백분위)" }, url: "https://admission.skku.edu/" },
  "한양대": { close: "2027-01-07T18:00", reg: "2/12 16시", extra: "2/18 16시", conv: { date: "2026-12-24", note: "입학처 공지" }, url: "https://go.hanyang.ac.kr/" },
  "중앙대": { close: "2027-01-07T18:00", reg: "2/12", extra: "2/18", extraNote: "시각은 입학처 확인", unofficial: true, conv: null }
};

// 접수 마감(로컬 시각 문자열)에서 화면용 마감·경쟁률 공개 시각을 계산
function getApplyTimes(close) {
  const [, m, dd, h] = close.match(/^\d{4}-(\d{2})-(\d{2})T(\d{2})/).map(Number);
  const day = `${m}/${dd}`;
  return { day, close: `${day} ${h}시`, last: `${day} ${h - 3}시`, final: `${m}/${dd + 1} 9시` };
}

const SCHEDULE_MILESTONES = [
  { label: "수능성적 발표", date: "2026-12-11", tone: "announce" },
  { label: "정시 모집인원 확정", date: "2027-01-03", tone: "announce" },
  { label: "정시 접수 시작", date: "2027-01-04", tone: "study" },
  { label: "고려대·이화여대 접수 마감", date: "2027-01-06", tone: "suneung" },
  { label: "서강·성균관·한양 접수 마감", date: "2027-01-07", tone: "register" },
  { label: "정시 발표 마감", date: "2027-02-05", tone: "announce" },
  { label: "정시 등록 시작", date: "2027-02-10", tone: "register" },
  { label: "정시 등록 마감", date: "2027-02-12", tone: "register" },
  { label: "추합 등록 마감", date: "2027-02-18", tone: "register" },
  { label: "추가모집 마감", date: "2027-02-26", tone: "register" }
];

// 희망대학별 마감과 이월·경쟁률 공개 일정 (달력 칸에서 먼저 보이도록 기본 일정의 맨 앞에 둠)
const UNIV_SCHEDULE_EVENTS = [
  { id: "ev-1230-carry", date: "2026-12-30", title: "수시 충원 등록 마감", time: "~22:00", category: "announce", desc: "이후 수시 이월 인원이 정해지고, 대학별 정시 최종 모집인원이 1/3까지 차례로 공지됩니다. 모의지원 기록의 '모집(이월포함)'을 고치세요." },
  { id: "ev-0103-quota", date: "2027-01-03", title: "모집인원 확정 (이월 반영)", time: "종일", category: "announce", desc: "한양대는 이날 입학처 홈페이지에 공지합니다(모집요강). 다른 대학은 12/30~1/3 사이 입학처 공지를 확인하세요." },
  { id: "ev-0106-ewha", date: "2027-01-06", title: "접수마감 이화여대", time: "17:00", category: "register", desc: "마지막 중간 경쟁률은 14:00, 최종 경쟁률은 1/7 09:00 공개. 접수 마감은 기사 기준이니 입학처에서 한 번 더 확인하세요." },
  { id: "ev-0106-ku", date: "2027-01-06", title: "접수마감 고려대", time: "18:00", category: "register", desc: "마지막 중간 경쟁률은 15:00, 최종 경쟁률은 1/7 09:00 공개 (마감은 모집요강 기준)" },
  { id: "ev-0107-close", date: "2027-01-07", title: "접수마감 서강대·성균관대·한양대", time: "18:00", category: "register", desc: "마지막 중간 경쟁률은 15:00, 최종 경쟁률은 1/8 09:00 공개 (마감은 모집요강 기준)" },
  { id: "ev-0107-final", date: "2027-01-07", title: "최종 경쟁률 (고려대·이화여대)", time: "09:00", category: "announce", desc: "1/6 마감 대학의 최종 경쟁률 공개" },
  { id: "ev-0108-final", date: "2027-01-08", title: "최종 경쟁률 (서강대·성균관대·한양대)", time: "09:00", category: "announce", desc: "1/7 마감 대학의 최종 경쟁률 공개" },
  { id: "ev-0212-univ", date: "2027-02-12", title: "등록마감 고려대 14시", time: "14:00", category: "register", desc: "고려대는 14:00에 마감합니다. 서강대·성균관대·한양대·이화여대는 16:00 마감 (이화여대는 입시정보 사이트 기준)" },
  { id: "ev-0215-ku", date: "2027-02-15", title: "고려대 1차 추합 등록 마감", time: "10:00", category: "register", desc: "1차 추합 발표는 2/13 10:00. 2차 추합은 이날 14:00에 발표합니다." },
  { id: "ev-0216-ku", date: "2027-02-16", title: "고려대 2·3차 추합 등록 마감", time: "10:00·17:00", category: "register", desc: "2차 등록은 10:00, 3차 등록은 17:00까지. 3차 발표 14:00, 4차 발표 20:00" },
  { id: "ev-0217-ku", date: "2027-02-17", title: "고려대 4차 추합 등록 마감", time: "10:00", category: "register", desc: "등록 포기 신청도 10:00까지. 5차부터는 14:00~18:00에 전화로 개별 통보합니다." },
  { id: "ev-0218-hyu", date: "2027-02-18", title: "한양대 추합 등록 마감", time: "16:00", category: "register", desc: "한양대는 공통 마감(22:00)보다 이른 16:00에 마감합니다." }
];

const SCHEDULE_DEFAULT_EVENTS = [
  ...UNIV_SCHEDULE_EVENTS,

  // 2026년 11월
  { id: "ev-1119", date: "2026-11-19", title: "수능 (대학수학능력시험)", time: "08:40~17:45", category: "suneung", desc: "2027학년도 대학수학능력시험 응시일" },

  // 2026년 12월
  { id: "ev-1211", date: "2026-12-11", title: "수능성적 발표", time: "09:00", category: "announce", desc: "수능 성적통지표 발표 및 배부 (1일차)" },
  { id: "ev-1212", date: "2026-12-12", title: "수능성적 발표", time: "종일", category: "announce", desc: "수능 성적 확인 및 정시 환산점수 최종 점검 (2일차)" },

  // 2027년 1월 (대교협 2027학년도 정시모집 원서접수 및 군별 전형기간)
  { id: "ev-0104", date: "2027-01-04", title: "정시 접수", time: "시작일", category: "register", desc: "정시 모집 원서접수 (1일차) · 대교협 기준 1/4~1/7 중 대학별 3일 이상" },
  { id: "ev-0105", date: "2027-01-05", title: "정시 접수", time: "종일", category: "register", desc: "정시 모집 원서접수 (2일차)" },
  { id: "ev-0106", date: "2027-01-06", title: "정시 접수", time: "종일", category: "register", desc: "정시 모집 원서접수 (3일차)" },
  { id: "ev-0107", date: "2027-01-07", title: "정시 접수", time: "마감일", category: "register", desc: "정시 모집 원서접수 마감 (4일차) · 대학별 마감일(1/6 또는 1/7) 및 마감시각 모집요강 필수 확인" },
  { id: "ev-0111", date: "2027-01-11", title: "가군 전형기간 (1/11~1/17)", time: "7일간", category: "suneung", desc: "대교협 2027학년도 정시 가군 전형기간 (면접·실기 등 대학별 고사 실시)" },
  { id: "ev-0118", date: "2027-01-18", title: "나군 전형기간 (1/18~1/24)", time: "7일간", category: "suneung", desc: "대교협 2027학년도 정시 나군 전형기간 (면접·실기 등 대학별 고사 실시)" },
  { id: "ev-0125", date: "2027-01-25", title: "다군 전형기간 (1/25~1/31)", time: "7일간", category: "suneung", desc: "대교협 2027학년도 정시 다군 전형기간 (면접·실기 등 대학별 고사 실시)" },

  // 2027년 2월 (대교협 2027학년도 정시모집 및 추가모집 기본일정)
  { id: "ev-0205", date: "2027-02-05", title: "정시 발표 마감 (최초 합격자)", time: "~마감", category: "announce", desc: "정시모집 최초 합격자 발표 마감일 (대학별 발표일 상이 · 입학처 공지 확인)" },
  { id: "ev-0210", date: "2027-02-10", title: "정시 등록 (최초 합격자)", time: "시작일", category: "register", desc: "정시모집 최초 합격자 등록 기간 (1일차)" },
  { id: "ev-0211", date: "2027-02-11", title: "정시 등록 (최초 합격자)", time: "종일", category: "register", desc: "정시모집 최초 합격자 등록 기간 (2일차)" },
  { id: "ev-0212", date: "2027-02-12", title: "정시 등록 (최초 합격자)", time: "마감일", category: "register", desc: "정시모집 최초 합격자 등록 마감 (3일차)" },
  { id: "ev-0213", date: "2027-02-13", title: "추합 발표 (정시 충원)", time: "시작일", category: "announce", desc: "정시 미등록 충원 합격 통보 기간 (1일차)" },
  { id: "ev-0214", date: "2027-02-14", title: "추합 발표 (정시 충원)", time: "종일", category: "announce", desc: "정시 미등록 충원 합격 통보 기간 (2일차)" },
  { id: "ev-0215", date: "2027-02-15", title: "추합 발표 (정시 충원)", time: "종일", category: "announce", desc: "정시 미등록 충원 합격 통보 기간 (3일차)" },
  { id: "ev-0216", date: "2027-02-16", title: "추합 발표 (정시 충원)", time: "종일", category: "announce", desc: "정시 미등록 충원 합격 통보 기간 (4일차)" },
  { id: "ev-0217", date: "2027-02-17", title: "추합 발표 (정시 충원)", time: "~18:00", category: "announce", desc: "정시 미등록 충원 합격 통보 기간 (5일차) 마감 · 홈페이지 발표는 14시까지, 14~18시는 개별 통보만" },
  { id: "ev-0218", date: "2027-02-18", title: "추합 등록 마감 (정시 충원)", time: "~22:00", category: "register", desc: "정시 미등록 충원 합격자 등록 마감 (대교협 2027학년도 시행계획 · 대학별 마감 시각은 입학처 공지 확인)" },
  { id: "ev-0219", date: "2027-02-19", title: "추가모집 시작 (2/19~2/26)", time: "시작일", category: "register", desc: "대교협 2027학년도 정시 미충원 결원 대상 추가모집 원서접수·전형·발표·등록 기간" },
  { id: "ev-0226", date: "2027-02-26", title: "추가모집 통보·등록 마감", time: "~22:00", category: "register", desc: "추가모집 합격 통보 18:00 마감 (14시 이후 개별 통보), 최종 등록 22:00 마감" }
];

// 저장돼 있던 옛 접수 일정(1.8~1.9, 잘못된 마감일)을 정리합니다. 직접 추가한 일정은 그대로 둡니다.
const RETIRED_EVENT_IDS = ["ev-0108", "ev-0109"];

function replaceRetiredEvents(events) {
  const kept = events.filter((ev) => !RETIRED_EVENT_IDS.includes(ev.id));
  return kept.length === events.length ? events : kept;
}

// 이미 일정을 저장해 둔 브라우저에 대학별 마감·전형·충원·추가모집 일정을 한 번만 더합니다.
function addPeriodEvents(events) {
  const have = new Set(events.map((ev) => ev.id));
  const fresh = SCHEDULE_DEFAULT_EVENTS.filter((ev) => !have.has(ev.id));
  return fresh.length ? fresh.concat(events.map((ev) => ({ ...ev }))) : events;
}
