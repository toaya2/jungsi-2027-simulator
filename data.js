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

const RAW_ADMISSION_RECORDS = [
  // ── 적정 구간 (합격률 80%↑ · 적정점수 이상) · 63개 ──
  { id: "EWHA-초등교육과-가", univ: "이화여자대학교", shortUniv: "이화여대", univType: "★교대", major: "초등교육과", group: "가", status: "적정점수 이상", suneung: 950.22, naesin: 0.00, myScore: 950.22, myPct: 2.545, rank: 11867, cutProper: 944.74, cutExpected: 939.02, cutBold: 925.44, pctProper: 3.33, pctExpected: 4.37, pctBold: 7.14, quota: 16, pastPass: [5.60, 5.93, 6.07, 9.37, 3.12], past70: [4.93, 5.23, 5.23, 8.28, 2.50] },
  { id: "SKKU-경영학과-나", univ: "성균관대학교", shortUniv: "성균관대", univType: "성균관", major: "경영학과", group: "나", status: "적정점수 이상", suneung: 970.08, naesin: 0.00, myScore: 970.08, myPct: 1.480, rank: 6902, cutProper: 962.47, cutExpected: 953.60, cutBold: 945.49, pctProper: 2.08, pctExpected: 2.92, pctBold: 3.69, quota: 77, pastPass: [2.74, 4.02, 3.37, 5.13, 4.05], past70: [2.36, 3.12, 3.27, 3.82, 3.85] },
  { id: "SKKU-사회과학계열-가", univ: "성균관대학교", shortUniv: "성균관대", univType: "성균관", major: "사회과학계열", group: "가", status: "적정점수 이상", suneung: 654.85, naesin: 0.00, myScore: 654.85, myPct: 1.875, rank: 8742, cutProper: 654.22, cutExpected: 650.09, cutBold: 646.25, pctProper: 1.98, pctExpected: 2.71, pctBold: 3.56, quota: 196, pastPass: [3.16, 4.38, 3.84, 4.02, 4.34], past70: [2.85, 3.79, 3.63, 3.83, 3.88] },
  { id: "SKKU-영상학과-나", univ: "성균관대학교", shortUniv: "성균관대", univType: "성균관", major: "영상학과", group: "나", status: "적정점수 이상", suneung: 958.75, naesin: 0.00, myScore: 958.75, myPct: 2.098, rank: 9753, cutProper: 954.47, cutExpected: 946.04, cutBold: 936.02, pctProper: 2.50, pctExpected: 3.29, pctBold: 4.12, quota: 15, pastPass: [3.14, 4.27, 4.15, 4.77, 5.37], past70: [2.95, 3.80, 4.00, 4.49, 4.50] },
  { id: "SKKU-의상학과-가", univ: "성균관대학교", shortUniv: "성균관대", univType: "성균관", major: "의상학과", group: "가", status: "적정점수 이상", suneung: 657.07, naesin: 0.00, myScore: 657.07, myPct: 1.665, rank: 7762, cutProper: 652.25, cutExpected: 648.21, cutBold: 643.49, pctProper: 2.50, pctExpected: 3.46, pctBold: 4.79, quota: 15, pastPass: [3.15, 3.98, 4.90, 4.89, 5.71], past70: [3.09, 3.84, 4.59, 4.83, 5.10] },
  { id: "SKKU-인문과학계열-나", univ: "성균관대학교", shortUniv: "성균관대", univType: "성균관", major: "인문과학계열", group: "나", status: "적정점수 이상", suneung: 962.75, naesin: 0.00, myScore: 962.75, myPct: 1.887, rank: 8798, cutProper: 957.22, cutExpected: 949.54, cutBold: 941.17, pctProper: 2.44, pctExpected: 3.23, pctBold: 4.04, quota: 168, pastPass: [3.27, 4.27, 4.61, 4.90, 5.12], past70: [2.95, 3.84, 4.37, 4.58, 4.87] },
  { id: "EWHA-과학교육과-나", univ: "이화여자대학교", shortUniv: "이화여대", univType: "이화여", major: "과학교육과", group: "나", status: "적정점수 이상", suneung: 950.85, naesin: 0.00, myScore: 950.85, myPct: 3.032, rank: 14139, cutProper: 948.16, cutExpected: 940.37, cutBold: 934.69, pctProper: 3.53, pctExpected: 4.93, pctBold: 5.91, quota: 43, pastPass: [5.58, 5.76, 6.95, 6.67, 7.76], past70: [4.87, 5.05, 6.44, 6.60, 7.27] },
  { id: "EWHA-교육공학과-나", univ: "이화여자대학교", shortUniv: "이화여대", univType: "이화여", major: "교육공학과", group: "나", status: "적정점수 이상", suneung: 950.22, naesin: 0.00, myScore: 950.22, myPct: 2.545, rank: 11867, cutProper: 939.85, cutExpected: 932.95, cutBold: 927.49, pctProper: 4.19, pctExpected: 5.51, pctBold: 6.70, quota: 14, pastPass: [6.16, 7.68, 6.56, 6.11, 6.62], past70: [5.32, 6.72, 6.10, 5.61, 5.85] },
  { id: "EWHA-교육학과-나", univ: "이화여자대학교", shortUniv: "이화여대", univType: "이화여", major: "교육학과", group: "나", status: "적정점수 이상", suneung: 950.22, naesin: 0.00, myScore: 950.22, myPct: 2.545, rank: 11867, cutProper: 938.74, cutExpected: 931.91, cutBold: 927.07, pctProper: 4.43, pctExpected: 5.68, pctBold: 6.77, quota: 12, pastPass: [6.17, 6.94, 6.86, 6.52, 5.82], past70: [5.34, 6.09, 6.43, 5.79, 5.61] },
  { id: "EWHA-국어교육과-가", univ: "이화여자대학교", shortUniv: "이화여대", univType: "이화여", major: "국어교육과", group: "가", status: "적정점수 이상", suneung: 950.22, naesin: 0.00, myScore: 950.22, myPct: 2.545, rank: 11867, cutProper: 938.76, cutExpected: 931.97, cutBold: 927.12, pctProper: 4.42, pctExpected: 5.67, pctBold: 6.77, quota: 12, pastPass: [5.95, 6.69, 6.65, 6.90, 7.56], past70: [5.19, 5.85, 6.29, 6.36, 5.31] },
  { id: "EWHA-뇌인지과학부/인문-나", univ: "이화여자대학교", shortUniv: "이화여대", univType: "이화여", major: "뇌인지과학부/인문", group: "나", status: "적정점수 이상", suneung: 950.22, naesin: 0.00, myScore: 950.22, myPct: 2.545, rank: 11867, cutProper: 948.29, cutExpected: 941.33, cutBold: 932.46, pctProper: 2.82, pctExpected: 3.91, pctBold: 5.60, quota: 5, pastPass: [4.57, 6.96, 4.74, 4.28, 9.06], past70: [3.94, 6.11, 3.63, 3.95, 7.00] },
  { id: "EWHA-사회과교육과-나", univ: "이화여자대학교", shortUniv: "이화여대", univType: "이화여", major: "사회과교육과", group: "나", status: "적정점수 이상", suneung: 950.22, naesin: 0.00, myScore: 950.22, myPct: 2.545, rank: 11867, cutProper: 940.82, cutExpected: 934.07, cutBold: 928.77, pctProper: 4.00, pctExpected: 5.26, pctBold: 6.33, quota: 35, pastPass: [5.95, 6.69, 6.49, 6.03, 6.12], past70: [5.19, 5.87, 6.34, 5.95, 5.84] },
  { id: "EWHA-수학교육과-가", univ: "이화여자대학교", shortUniv: "이화여대", univType: "이화여", major: "수학교육과", group: "가", status: "적정점수 이상", suneung: 950.85, naesin: 0.00, myScore: 950.85, myPct: 3.032, rank: 14139, cutProper: 949.32, cutExpected: 942.15, cutBold: 936.12, pctProper: 3.37, pctExpected: 4.56, pctBold: 5.69, quota: 13, pastPass: [5.04, 5.49, 6.77, 6.20, 7.39], past70: [4.48, 4.71, 6.33, 5.78, 6.86] },
  { id: "EWHA-영어교육과-나", univ: "이화여자대학교", shortUniv: "이화여대", univType: "이화여", major: "영어교육과", group: "나", status: "적정점수 이상", suneung: 950.22, naesin: 0.00, myScore: 950.22, myPct: 2.545, rank: 11867, cutProper: 939.92, cutExpected: 933.14, cutBold: 927.99, pctProper: 4.18, pctExpected: 5.42, pctBold: 6.62, quota: 18, pastPass: [5.55, 6.69, 8.70, 6.20, 6.08], past70: [4.89, 5.87, 5.97, 5.95, 5.81] },
  { id: "EWHA-유아교육과-나", univ: "이화여자대학교", shortUniv: "이화여대", univType: "이화여", major: "유아교육과", group: "나", status: "적정점수 이상", suneung: 950.22, naesin: 0.00, myScore: 950.22, myPct: 2.545, rank: 11867, cutProper: 939.63, cutExpected: 932.91, cutBold: 928.02, pctProper: 4.21, pctExpected: 5.53, pctBold: 6.61, quota: 16, pastPass: [6.36, 6.98, 7.08, 6.47, 6.44], past70: [5.49, 6.16, 6.72, 6.41, 6.28] },
  { id: "EWHA-인공지능데이터사이언스학부/인문-다", univ: "이화여자대학교", shortUniv: "이화여대", univType: "이화여", major: "인공지능데이터사이언스학부/인문", group: "다", status: "적정점수 이상", suneung: 950.22, naesin: 0.00, myScore: 950.22, myPct: 2.545, rank: 11867, cutProper: 945.10, cutExpected: 938.82, cutBold: 930.11, pctProper: 3.27, pctExpected: 4.41, pctBold: 6.02, quota: 22, pastPass: [4.56, 5.26, null, null, 3.47], past70: [3.92, 4.68, null, null, 3.02] },
  { id: "EWHA-통합선발/인문-나", univ: "이화여자대학교", shortUniv: "이화여대", univType: "이화여", major: "통합선발/인문", group: "나", status: "적정점수 이상", suneung: 950.22, naesin: 0.00, myScore: 950.22, myPct: 2.545, rank: 11867, cutProper: 941.91, cutExpected: 936.23, cutBold: 930.68, pctProper: 3.76, pctExpected: 4.89, pctBold: 5.91, quota: 174, pastPass: [5.17, 5.88, 6.22, 6.88, 5.44], past70: [4.49, 5.17, 5.25, 5.24, 4.87] },
  { id: "EWHA-통합선발/자연-나", univ: "이화여자대학교", shortUniv: "이화여대", univType: "이화여", major: "통합선발/자연", group: "나", status: "적정점수 이상", suneung: 950.85, naesin: 0.00, myScore: 950.85, myPct: 3.032, rank: 14139, cutProper: 949.58, cutExpected: 942.74, cutBold: 936.69, pctProper: 3.31, pctExpected: 4.43, pctBold: 5.56, quota: 149, pastPass: [5.03, 5.52, 6.31, 6.16, 7.22], past70: [4.46, 4.75, 5.48, 5.69, 6.40] },
  { id: "EWHA-특수교육과-나", univ: "이화여자대학교", shortUniv: "이화여대", univType: "이화여", major: "특수교육과", group: "나", status: "적정점수 이상", suneung: 950.22, naesin: 0.00, myScore: 950.22, myPct: 2.545, rank: 11867, cutProper: 937.17, cutExpected: 929.87, cutBold: 925.05, pctProper: 4.70, pctExpected: 6.08, pctBold: 7.23, quota: 15, pastPass: [6.49, 7.43, 7.94, 6.71, 6.72], past70: [5.58, 6.37, 6.71, 6.52, 6.46] },
  { id: "CAU-간호학과/인문-나", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "간호학과/인문", group: "나", status: "적정점수 이상", suneung: 678.22, naesin: 100.00, myScore: 778.22, myPct: 2.353, rank: 10969, cutProper: 769.16, cutExpected: 763.72, cutBold: 754.87, pctProper: 4.40, pctExpected: 5.81, pctBold: 8.92, quota: 50, pastPass: [7.63, 5.83, 5.40, 6.25, 6.06], past70: [5.23, 5.14, 5.11, 5.98, 5.63] },
  { id: "CAU-간호학과/자연-나", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "간호학과/자연", group: "나", status: "적정점수 이상", suneung: 679.13, naesin: 100.00, myScore: 779.13, myPct: 2.867, rank: 13366, cutProper: 776.39, cutExpected: 771.95, cutBold: 765.99, pctProper: 3.42, pctExpected: 4.53, pctBold: 5.94, quota: 40, pastPass: [4.70, 4.84, 5.72, 8.06, 6.46], past70: [4.14, 4.32, 5.48, 6.14, 6.02] },
  { id: "CAU-경영학부(경영학)-다", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "경영학부(경영학)", group: "다", status: "적정점수 이상", suneung: 678.22, naesin: 100.00, myScore: 778.22, myPct: 2.353, rank: 10969, cutProper: 776.69, cutExpected: 772.63, cutBold: 769.99, pctProper: 2.71, pctExpected: 3.52, pctBold: 4.24, quota: 211, pastPass: [4.17, 5.05, 4.73, 5.01, 5.18], past70: [4.08, 4.43, 4.42, 4.78, 4.92] },
  { id: "CAU-경영학부(글로벌금융)-가", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "경영학부(글로벌금융)", group: "가", status: "적정점수 이상", suneung: 678.22, naesin: 100.00, myScore: 778.22, myPct: 2.353, rank: 10969, cutProper: 775.69, cutExpected: 771.42, cutBold: 768.25, pctProper: 2.91, pctExpected: 3.81, pctBold: 4.68, quota: 24, pastPass: [4.22, 5.65, 4.89, 6.58, 4.95], past70: [3.93, 5.07, 4.61, 5.02, 4.67] },
  { id: "CAU-경제학부-나", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "경제학부", group: "나", status: "적정점수 이상", suneung: 678.22, naesin: 100.00, myScore: 778.22, myPct: 2.353, rank: 10969, cutProper: 775.29, cutExpected: 771.06, cutBold: 767.19, pctProper: 2.99, pctExpected: 3.91, pctBold: 4.91, quota: 54, pastPass: [4.32, 7.01, 4.93, 6.15, null], past70: [3.83, 6.17, 4.87, 5.52, null] },
  { id: "CAU-공공인재학부-가", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "공공인재학부", group: "가", status: "적정점수 이상", suneung: 678.22, naesin: 100.00, myScore: 778.22, myPct: 2.353, rank: 10969, cutProper: 773.57, cutExpected: 769.96, cutBold: 764.66, pctProper: 3.29, pctExpected: 4.26, pctBold: 5.51, quota: 54, pastPass: [5.07, 5.62, 5.40, 5.63, 5.83], past70: [4.32, 5.03, 5.33, 5.35, 5.70] },
  { id: "CAU-공연영상창작학부(영화)-나", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "공연영상창작학부(영화)", group: "나", status: "적정점수 이상", suneung: 679.80, naesin: 100.00, myScore: 779.80, myPct: 2.294, rank: 10697, cutProper: 772.30, cutExpected: 768.24, cutBold: 762.58, pctProper: 3.80, pctExpected: 4.72, pctBold: 6.33, quota: 22, pastPass: [4.35, 5.87, 6.87, 6.73, 6.56], past70: [4.20, 5.06, 6.04, 6.42, 6.21] },
  { id: "CAU-광고홍보학과-나", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "광고홍보학과", group: "나", status: "적정점수 이상", suneung: 678.22, naesin: 100.00, myScore: 778.22, myPct: 2.353, rank: 10969, cutProper: 774.41, cutExpected: 770.83, cutBold: 765.56, pctProper: 3.11, pctExpected: 4.02, pctBold: 5.27, quota: 17, pastPass: [4.44, 5.92, 5.56, 7.27, null], past70: [4.19, 5.25, 5.26, 5.43, null] },
  { id: "CAU-교육학과-나", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "교육학과", group: "나", status: "적정점수 이상", suneung: 690.12, naesin: 100.00, myScore: 790.12, myPct: 1.850, rank: 8625, cutProper: 784.54, cutExpected: 780.40, cutBold: 775.14, pctProper: 2.83, pctExpected: 3.74, pctBold: 4.87, quota: 12, pastPass: [2.88, 4.72, 5.92, 6.06, null], past70: [2.74, 3.99, 5.74, 5.97, null] },
  { id: "CAU-국어국문학과-가", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "국어국문학과", group: "가", status: "적정점수 이상", suneung: 690.12, naesin: 100.00, myScore: 790.12, myPct: 1.850, rank: 8625, cutProper: 784.51, cutExpected: 780.51, cutBold: 775.56, pctProper: 2.86, pctExpected: 3.69, pctBold: 4.73, quota: 14, pastPass: [3.02, 3.99, 5.98, 5.96, null], past70: [2.86, 3.43, 5.75, 5.76, null] },
  { id: "CAU-국제물류학과-가", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "국제물류학과", group: "가", status: "적정점수 이상", suneung: 678.22, naesin: 100.00, myScore: 778.22, myPct: 2.353, rank: 10969, cutProper: 775.77, cutExpected: 771.56, cutBold: 768.52, pctProper: 2.89, pctExpected: 3.78, pctBold: 4.58, quota: 15, pastPass: [4.23, 5.89, 5.28, 5.38, null], past70: [4.15, 5.23, 5.10, 5.26, null] },
  { id: "CAU-도시계획부동산학과-나", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "도시계획부동산학과", group: "나", status: "적정점수 이상", suneung: 678.22, naesin: 100.00, myScore: 778.22, myPct: 2.353, rank: 10969, cutProper: 773.60, cutExpected: 769.98, cutBold: 764.72, pctProper: 3.28, pctExpected: 4.24, pctBold: 5.50, quota: 18, pastPass: [4.87, 5.50, 5.52, 5.67, null], past70: [4.42, 4.91, 5.30, 5.52, null] },
  { id: "CAU-문헌정보학과-나", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "문헌정보학과", group: "나", status: "적정점수 이상", suneung: 678.22, naesin: 100.00, myScore: 778.22, myPct: 2.353, rank: 10969, cutProper: 773.00, cutExpected: 768.83, cutBold: 764.14, pctProper: 3.44, pctExpected: 4.53, pctBold: 5.70, quota: 14, pastPass: [4.87, 5.68, 5.82, 5.97, null], past70: [4.57, 5.09, 5.76, 5.87, null] },
  { id: "CAU-미디어커뮤니케이션학부-가", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "미디어커뮤니케이션학부", group: "가", status: "적정점수 이상", suneung: 678.22, naesin: 100.00, myScore: 778.22, myPct: 2.353, rank: 10969, cutProper: 771.81, cutExpected: 767.63, cutBold: 763.19, pctProper: 3.70, pctExpected: 4.82, pctBold: 5.97, quota: 24, pastPass: [4.95, 5.68, 5.70, 7.42, 5.67], past70: [4.53, 5.09, 5.10, 5.53, 5.56] },
  { id: "CAU-사회기반시스템공학부(건설환경플랜트공학)-나", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "사회기반시스템공학부(건설환경플랜트공학)", group: "나", status: "적정점수 이상", suneung: 679.13, naesin: 100.00, myScore: 779.13, myPct: 2.867, rank: 13366, cutProper: 779.12, cutExpected: 774.75, cutBold: 764.67, pctProper: 2.87, pctExpected: 3.78, pctBold: 6.32, quota: 22, pastPass: [4.77, 4.99, 4.72, 5.00, null], past70: [3.46, 3.98, 4.62, 4.96, null] },
  { id: "CAU-사회복지학부-나", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "사회복지학부", group: "나", status: "적정점수 이상", suneung: 678.22, naesin: 100.00, myScore: 778.22, myPct: 2.353, rank: 10969, cutProper: 771.30, cutExpected: 766.85, cutBold: 762.45, pctProper: 3.84, pctExpected: 4.99, pctBold: 6.24, quota: 19, pastPass: [4.57, 7.01, 6.17, 8.06, null], past70: [4.48, 6.17, 5.81, 6.18, null] },
  { id: "CAU-사회학과-나", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "사회학과", group: "나", status: "적정점수 이상", suneung: 678.22, naesin: 100.00, myScore: 778.22, myPct: 2.353, rank: 10969, cutProper: 771.67, cutExpected: 766.98, cutBold: 762.81, pctProper: 3.75, pctExpected: 4.96, pctBold: 6.09, quota: 21, pastPass: [4.77, 6.34, 6.58, 6.11, null], past70: [4.39, 5.56, 5.36, 5.72, null] },
  { id: "CAU-산업보안학과/인문-수시이월", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "산업보안학과/인문", group: "수시이월", status: "적정점수 이상", suneung: 678.22, naesin: 100.00, myScore: 778.22, myPct: 2.353, rank: 10969, cutProper: 776.86, cutExpected: 771.91, cutBold: 767.55, pctProper: 2.66, pctExpected: 3.68, pctBold: 4.82, quota: 0, pastPass: [null, null, null, 4.11, null], past70: [null, null, null, 3.49, null] },
  { id: "CAU-심리학과-가", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "심리학과", group: "가", status: "적정점수 이상", suneung: 678.22, naesin: 100.00, myScore: 778.22, myPct: 2.353, rank: 10969, cutProper: 773.21, cutExpected: 769.31, cutBold: 764.11, pctProper: 3.36, pctExpected: 4.38, pctBold: 5.71, quota: 19, pastPass: [5.61, 6.05, 5.36, 5.54, null], past70: [4.53, 5.38, 5.30, 5.45, null] },
  { id: "CAU-아시아문화학부(일본어문학)-나", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "아시아문화학부(일본어문학)", group: "나", status: "적정점수 이상", suneung: 690.12, naesin: 100.00, myScore: 790.12, myPct: 1.850, rank: 8625, cutProper: 783.50, cutExpected: 779.58, cutBold: 774.63, pctProper: 3.05, pctExpected: 3.93, pctBold: 5.04, quota: 10, pastPass: [3.46, 4.77, 6.08, 6.89, null], past70: [3.32, 4.07, 5.90, 6.24, null] },
  { id: "CAU-아시아문화학부(중국어문학)-나", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "아시아문화학부(중국어문학)", group: "나", status: "적정점수 이상", suneung: 690.12, naesin: 100.00, myScore: 790.12, myPct: 1.850, rank: 8625, cutProper: 784.05, cutExpected: 780.39, cutBold: 775.37, pctProper: 2.91, pctExpected: 3.74, pctBold: 4.79, quota: 12, pastPass: [3.49, 4.04, 6.15, 6.61, null], past70: [3.20, 3.44, 6.05, 6.49, null] },
  { id: "CAU-역사학과-나", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "역사학과", group: "나", status: "적정점수 이상", suneung: 690.12, naesin: 100.00, myScore: 790.12, myPct: 1.850, rank: 8625, cutProper: 783.54, cutExpected: 778.94, cutBold: 774.12, pctProper: 3.05, pctExpected: 4.02, pctBold: 5.14, quota: 12, pastPass: [3.46, 4.70, 6.32, 6.97, null], past70: [3.23, 3.97, 6.02, 6.27, null] },
  { id: "CAU-영어교육과-나", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "영어교육과", group: "나", status: "적정점수 이상", suneung: 690.12, naesin: 100.00, myScore: 790.12, myPct: 1.850, rank: 8625, cutProper: 783.66, cutExpected: 779.66, cutBold: 775.29, pctProper: 3.03, pctExpected: 3.89, pctBold: 4.82, quota: 20, pastPass: [3.31, 4.68, 6.03, 6.25, 5.88], past70: [3.03, 3.94, 5.72, 6.03, 5.82] },
  { id: "CAU-영어영문학과-가", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "영어영문학과", group: "가", status: "적정점수 이상", suneung: 690.12, naesin: 100.00, myScore: 790.12, myPct: 1.850, rank: 8625, cutProper: 783.50, cutExpected: 779.57, cutBold: 774.78, pctProper: 3.05, pctExpected: 3.93, pctBold: 5.01, quota: 34, pastPass: [3.80, 4.66, 6.04, 6.29, null], past70: [3.46, 3.91, 5.92, 5.99, null] },
  { id: "CAU-유럽문화학부(독일어문학)-수시이월", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "유럽문화학부(독일어문학)", group: "수시이월", status: "적정점수 이상", suneung: 690.12, naesin: 100.00, myScore: 790.12, myPct: 1.850, rank: 8625, cutProper: 783.50, cutExpected: 779.58, cutBold: 774.77, pctProper: 3.05, pctExpected: 3.93, pctBold: 5.01, quota: 0, pastPass: [null, null, 6.08, 6.82, null], past70: [null, null, 6.00, 6.69, null] },
  { id: "CAU-유럽문화학부(러시아어문학)-수시이월", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "유럽문화학부(러시아어문학)", group: "수시이월", status: "적정점수 이상", suneung: 690.12, naesin: 100.00, myScore: 790.12, myPct: 1.850, rank: 8625, cutProper: 783.55, cutExpected: 778.90, cutBold: 774.10, pctProper: 3.05, pctExpected: 4.03, pctBold: 5.15, quota: 0, pastPass: [null, null, 6.52, 6.89, null], past70: [null, null, 6.41, 6.64, null] },
  { id: "CAU-유럽문화학부(프랑스어문학)-수시이월", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "유럽문화학부(프랑스어문학)", group: "수시이월", status: "적정점수 이상", suneung: 690.12, naesin: 100.00, myScore: 790.12, myPct: 1.850, rank: 8625, cutProper: 783.52, cutExpected: 779.24, cutBold: 774.52, pctProper: 3.05, pctExpected: 3.96, pctBold: 5.06, quota: 0, pastPass: [null, null, 6.24, 6.97, null], past70: [null, null, 5.88, 6.44, null] },
  { id: "CAU-유아교육과-나", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "유아교육과", group: "나", status: "적정점수 이상", suneung: 690.12, naesin: 100.00, myScore: 790.12, myPct: 1.850, rank: 8625, cutProper: 782.51, cutExpected: 778.02, cutBold: 770.85, pctProper: 3.26, pctExpected: 4.27, pctBold: 6.23, quota: 10, pastPass: [3.65, 4.89, 6.52, 6.97, null], past70: [3.59, 4.14, 6.39, 6.82, null] },
  { id: "CAU-응용통계학과-가", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "응용통계학과", group: "가", status: "적정점수 이상", suneung: 678.22, naesin: 100.00, myScore: 778.22, myPct: 2.353, rank: 10969, cutProper: 777.78, cutExpected: 773.54, cutBold: 769.30, pctProper: 2.50, pctExpected: 3.30, pctBold: 4.38, quota: 14, pastPass: [4.13, 4.32, 4.60, 4.66, null], past70: [3.67, 3.82, 4.47, 4.44, null] },
  { id: "CAU-정치국제학과-가", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "정치국제학과", group: "가", status: "적정점수 이상", suneung: 678.22, naesin: 100.00, myScore: 778.22, myPct: 2.353, rank: 10969, cutProper: 772.96, cutExpected: 768.78, cutBold: 764.08, pctProper: 3.45, pctExpected: 4.54, pctBold: 5.72, quota: 20, pastPass: [4.87, 5.95, 5.66, 5.84, null], past70: [4.39, 5.31, 5.32, 5.61, null] },
  { id: "CAU-철학과-나", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "철학과", group: "나", status: "적정점수 이상", suneung: 690.12, naesin: 100.00, myScore: 790.12, myPct: 1.850, rank: 8625, cutProper: 783.51, cutExpected: 779.37, cutBold: 774.53, pctProper: 3.05, pctExpected: 3.94, pctBold: 5.06, quota: 12, pastPass: [3.53, 4.75, 6.15, 6.95, null], past70: [3.03, 4.04, 6.02, 6.31, null] },
  { id: "CAU-체육교육과-나", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대예", major: "체육교육과", group: "나", status: "적정점수 이상", suneung: 613.44, naesin: 0.00, myScore: 613.44, myPct: 1.850, rank: 8625, cutProper: 603.01, cutExpected: 598.77, cutBold: 594.08, pctProper: 4.19, pctExpected: 5.32, pctBold: 7.03, quota: 15, pastPass: [4.82, 3.73, 8.76, 8.41, 9.06], past70: [4.14, 3.22, 7.59, 7.77, 7.95] },
  { id: "HYU-교육학과-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "교육학과", group: "가", status: "적정점수 이상", suneung: 847.52, naesin: 0.00, myScore: 847.52, myPct: 2.265, rank: 10561, cutProper: 845.65, cutExpected: 840.22, cutBold: 833.44, pctProper: 2.54, pctExpected: 3.29, pctBold: 4.47, quota: 9, pastPass: [4.00, 5.54, 4.96, 4.55, 4.82], past70: [3.33, 4.90, 4.50, 4.41, 4.78] },
  { id: "HYU-국어교육과-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "국어교육과", group: "가", status: "적정점수 이상", suneung: 847.52, naesin: 0.00, myScore: 847.52, myPct: 2.265, rank: 10561, cutProper: 847.49, cutExpected: 842.05, cutBold: 837.26, pctProper: 2.31, pctExpected: 3.04, pctBold: 3.80, quota: 10, pastPass: [3.55, 3.93, 4.75, 4.75, 5.39], past70: [3.42, 3.40, 4.48, 4.53, 4.40] },
  { id: "HYU-국어국문학과-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "국어국문학과", group: "가", status: "적정점수 이상", suneung: 847.52, naesin: 0.00, myScore: 847.52, myPct: 2.265, rank: 10561, cutProper: 846.02, cutExpected: 841.08, cutBold: 836.30, pctProper: 2.49, pctExpected: 3.20, pctBold: 3.92, quota: 13, pastPass: [3.41, 4.61, 5.01, 5.17, 5.29], past70: [3.35, 3.96, 4.49, 4.78, 4.94] },
  { id: "HYU-국제학부-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "국제학부", group: "가", status: "적정점수 이상", suneung: 847.52, naesin: 0.00, myScore: 847.52, myPct: 2.265, rank: 10561, cutProper: 844.67, cutExpected: 839.25, cutBold: 834.82, pctProper: 2.70, pctExpected: 3.46, pctBold: 4.23, quota: 9, pastPass: [4.54, 4.38, 4.89, 4.87, 6.20], past70: [3.25, 3.80, 4.02, 4.24, 5.31] },
  { id: "HYU-사학과-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "사학과", group: "가", status: "적정점수 이상", suneung: 847.52, naesin: 0.00, myScore: 847.52, myPct: 2.265, rank: 10561, cutProper: 844.90, cutExpected: 839.52, cutBold: 833.34, pctProper: 2.65, pctExpected: 3.40, pctBold: 4.48, quota: 9, pastPass: [5.49, 4.65, 4.80, 4.87, 7.15], past70: [3.61, 3.99, 4.63, 4.78, 5.46] },
  { id: "HYU-사회학과-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "사회학과", group: "가", status: "적정점수 이상", suneung: 847.52, naesin: 0.00, myScore: 847.52, myPct: 2.265, rank: 10561, cutProper: 847.32, cutExpected: 842.39, cutBold: 835.40, pctProper: 2.33, pctExpected: 3.01, pctBold: 4.15, quota: 13, pastPass: [4.19, 4.95, 4.33, 5.89, 4.59], past70: [3.30, 4.25, 4.19, 5.21, 4.25] },
  { id: "HYU-실내건축디자인학과-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "실내건축디자인학과", group: "가", status: "적정점수 이상", suneung: 844.67, naesin: 0.00, myScore: 844.67, myPct: 2.448, rank: 11413, cutProper: 840.66, cutExpected: 833.47, cutBold: 824.28, pctProper: 2.97, pctExpected: 4.13, pctBold: 5.87, quota: 9, pastPass: [5.15, 4.28, 6.04, null, null], past70: [3.34, 3.71, 4.69, null, null] },
  { id: "HYU-연극영화학과(영화)-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "연극영화학과(영화)", group: "가", status: "적정점수 이상", suneung: 847.52, naesin: 0.00, myScore: 847.52, myPct: 2.265, rank: 10561, cutProper: 846.03, cutExpected: 841.10, cutBold: 833.66, pctProper: 2.49, pctExpected: 3.19, pctBold: 4.46, quota: 10, pastPass: [3.88, 4.71, 5.15, 5.08, 5.49], past70: [3.67, 4.13, 4.86, 4.91, 5.09] },
  { id: "HYU-영어교육과-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "영어교육과", group: "가", status: "적정점수 이상", suneung: 847.52, naesin: 0.00, myScore: 847.52, myPct: 2.265, rank: 10561, cutProper: 846.01, cutExpected: 841.06, cutBold: 836.29, pctProper: 2.49, pctExpected: 3.20, pctBold: 3.92, quota: 11, pastPass: [3.88, 4.38, 4.67, 4.85, 5.07], past70: [3.72, 3.80, 4.48, 4.80, 4.63] },
  { id: "HYU-영어영문학과-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "영어영문학과", group: "가", status: "적정점수 이상", suneung: 847.52, naesin: 0.00, myScore: 847.52, myPct: 2.265, rank: 10561, cutProper: 847.18, cutExpected: 841.62, cutBold: 837.31, pctProper: 2.35, pctExpected: 3.09, pctBold: 3.79, quota: 24, pastPass: [3.49, 4.38, 4.91, 4.97, 5.22], past70: [3.37, 3.80, 4.38, 4.76, 4.66] },
  { id: "HYU-중어중문학과-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "중어중문학과", group: "가", status: "적정점수 이상", suneung: 847.52, naesin: 0.00, myScore: 847.52, myPct: 2.265, rank: 10561, cutProper: 845.74, cutExpected: 840.68, cutBold: 836.13, pctProper: 2.53, pctExpected: 3.24, pctBold: 3.97, quota: 19, pastPass: [3.70, 4.61, 4.85, 5.23, 5.36], past70: [3.62, 3.96, 4.63, 4.99, 5.31] },
  { id: "HYU-철학과-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "철학과", group: "가", status: "적정점수 이상", suneung: 847.52, naesin: 0.00, myScore: 847.52, myPct: 2.265, rank: 10561, cutProper: 843.81, cutExpected: 838.39, cutBold: 830.30, pctProper: 2.81, pctExpected: 3.59, pctBold: 5.02, quota: 7, pastPass: [3.70, 4.14, 5.29, 5.57, 8.52], past70: [3.42, 3.58, 4.56, 4.44, 5.73] },
  // ── 예상 구간 (합격률 50~79% · 예상점수 이상 ~ 적정점수 미만) · 67개 ──
  { id: "KU-노어노문학과[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "노어노문학과[교과]", group: "가", status: "예상점수 이상", suneung: 514.51, naesin: 196.00, myScore: 710.51, myPct: 2.440, rank: 11379, cutProper: 714.12, cutExpected: 710.39, cutBold: 707.20, pctProper: 1.80, pctExpected: 2.51, pctBold: 3.18, quota: 5, pastPass: [3.16, 3.45, 4.37, null, null], past70: [2.69, 2.95, 3.98, null, null] },
  { id: "KU-불어불문학과[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "불어불문학과[교과]", group: "가", status: "예상점수 이상", suneung: 514.51, naesin: 196.00, myScore: 710.51, myPct: 2.440, rank: 11379, cutProper: 712.99, cutExpected: 709.51, cutBold: 705.99, pctProper: 1.97, pctExpected: 2.72, pctBold: 3.46, quota: 5, pastPass: [2.98, 3.48, 3.87, null, null], past70: [2.53, 3.26, 3.44, null, null] },
  { id: "KU-서어서문학과[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "서어서문학과[교과]", group: "가", status: "예상점수 이상", suneung: 514.51, naesin: 196.00, myScore: 710.51, myPct: 2.440, rank: 11379, cutProper: 713.01, cutExpected: 709.57, cutBold: 706.03, pctProper: 1.96, pctExpected: 2.71, pctBold: 3.44, quota: 7, pastPass: [2.84, 3.52, 3.84, null, null], past70: [2.77, 3.06, 3.36, null, null] },
  { id: "KU-언어학과[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "언어학과[교과]", group: "가", status: "예상점수 이상", suneung: 514.51, naesin: 196.00, myScore: 710.51, myPct: 2.440, rank: 11379, cutProper: 713.22, cutExpected: 709.58, cutBold: 705.66, pctProper: 1.93, pctExpected: 2.70, pctBold: 3.53, quota: 4, pastPass: [2.99, 4.47, null, null, null], past70: [2.54, 4.47, null, null, null] },
  { id: "KU-역사교육과[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "역사교육과[교과]", group: "가", status: "예상점수 이상", suneung: 514.51, naesin: 196.00, myScore: 710.51, myPct: 2.440, rank: 11379, cutProper: 713.19, cutExpected: 709.56, cutBold: 704.43, pctProper: 1.93, pctExpected: 2.71, pctBold: 3.81, quota: 4, pastPass: [4.44, 2.76, null, null, null], past70: [3.84, 2.76, null, null, null] },
  { id: "KU-중어중문학과[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "중어중문학과[교과]", group: "가", status: "예상점수 이상", suneung: 514.51, naesin: 196.00, myScore: 710.51, myPct: 2.440, rank: 11379, cutProper: 713.68, cutExpected: 709.99, cutBold: 705.93, pctProper: 1.86, pctExpected: 2.61, pctBold: 3.48, quota: 7, pastPass: [3.50, 2.94, 4.34, null, null], past70: [2.94, 2.87, 3.92, null, null] },
  { id: "KU-지리교육과[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "지리교육과[교과]", group: "가", status: "예상점수 이상", suneung: 514.51, naesin: 196.00, myScore: 710.51, myPct: 2.440, rank: 11379, cutProper: 713.51, cutExpected: 710.08, cutBold: 706.74, pctProper: 1.88, pctExpected: 2.60, pctBold: 3.29, quota: 5, pastPass: [3.16, 4.45, 3.60, null, null], past70: [2.69, 3.89, 3.17, null, null] },
  { id: "KU-한국사학과[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "한국사학과[교과]", group: "가", status: "예상점수 이상", suneung: 514.51, naesin: 196.00, myScore: 710.51, myPct: 2.440, rank: 11379, cutProper: 713.66, cutExpected: 709.99, cutBold: 706.17, pctProper: 1.86, pctExpected: 2.61, pctBold: 3.38, quota: 3, pastPass: [2.60, 2.94, null, null, null], past70: [null, 2.94, null, null, null] },
  { id: "KU-한문학과[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "한문학과[교과]", group: "가", status: "예상점수 이상", suneung: 514.51, naesin: 196.00, myScore: 710.51, myPct: 2.440, rank: 11379, cutProper: 713.51, cutExpected: 709.85, cutBold: 706.08, pctProper: 1.88, pctExpected: 2.63, pctBold: 3.41, quota: 3, pastPass: [2.44, 3.05, null, null, null], past70: [null, 3.05, null, null, null] },
  { id: "SGU-경영학부-나", univ: "서강대학교", shortUniv: "서강대", univType: "서강대", major: "경영학부", group: "나", status: "예상점수 이상", suneung: 496.83, naesin: 0.00, myScore: 496.83, myPct: 2.386, rank: 11128, cutProper: 498.14, cutExpected: 496.20, cutBold: 494.64, pctProper: 2.03, pctExpected: 2.58, pctBold: 3.11, quota: 90, pastPass: [3.49, 3.52, 3.11, 3.79, 3.47], past70: [2.69, 2.84, 3.04, 3.32, 3.24] },
  { id: "SGU-경제학과-나", univ: "서강대학교", shortUniv: "서강대", univType: "서강대", major: "경제학과", group: "나", status: "예상점수 이상", suneung: 496.83, naesin: 0.00, myScore: 496.83, myPct: 2.386, rank: 11128, cutProper: 498.06, cutExpected: 496.14, cutBold: 494.53, pctProper: 2.05, pctExpected: 2.62, pctBold: 3.15, quota: 57, pastPass: [2.90, 3.65, 3.17, 3.69, 3.47], past70: [2.42, 2.81, 2.90, 3.26, 3.14] },
  { id: "SGU-글로벌한국학부-나", univ: "서강대학교", shortUniv: "서강대", univType: "서강대", major: "글로벌한국학부", group: "나", status: "예상점수 이상", suneung: 496.83, naesin: 0.00, myScore: 496.83, myPct: 2.386, rank: 11128, cutProper: 497.74, cutExpected: 495.14, cutBold: 492.51, pctProper: 2.15, pctExpected: 2.94, pctBold: 3.76, quota: 7, pastPass: [3.13, 3.52, 4.58, null, null], past70: [3.09, 3.23, 4.31, null, null] },
  { id: "SGU-기계공학과-나", univ: "서강대학교", shortUniv: "서강대", univType: "서강대", major: "기계공학과", group: "나", status: "예상점수 이상", suneung: 496.83, naesin: 0.00, myScore: 496.83, myPct: 2.386, rank: 11128, cutProper: 499.08, cutExpected: 496.29, cutBold: 491.17, pctProper: 1.78, pctExpected: 2.54, pctBold: 4.15, quota: 25, pastPass: [2.86, 4.29, 2.70, 2.74, 4.37], past70: [2.29, 2.67, 2.64, 2.54, 2.73] },
  { id: "SGU-물리학과-나", univ: "서강대학교", shortUniv: "서강대", univType: "서강대", major: "물리학과", group: "나", status: "예상점수 이상", suneung: 496.83, naesin: 0.00, myScore: 496.83, myPct: 2.386, rank: 11128, cutProper: 499.19, cutExpected: 496.43, cutBold: 492.74, pctProper: 1.76, pctExpected: 2.50, pctBold: 3.65, quota: 16, pastPass: [4.66, 2.89, 3.08, 2.96, 2.99], past70: [3.20, 2.53, 3.06, 2.77, 2.96] },
  { id: "SGU-사회과학부-나", univ: "서강대학교", shortUniv: "서강대", univType: "서강대", major: "사회과학부", group: "나", status: "예상점수 이상", suneung: 496.83, naesin: 0.00, myScore: 496.83, myPct: 2.386, rank: 11128, cutProper: 497.17, cutExpected: 494.89, cutBold: 491.19, pctProper: 2.31, pctExpected: 3.00, pctBold: 4.14, quota: 22, pastPass: [3.09, 4.93, 3.58, 3.75, 4.97], past70: [2.69, 3.70, 3.58, 3.59, 3.95] },
  { id: "SGU-생명과학과-나", univ: "서강대학교", shortUniv: "서강대", univType: "서강대", major: "생명과학과", group: "나", status: "예상점수 이상", suneung: 496.83, naesin: 0.00, myScore: 496.83, myPct: 2.386, rank: 11128, cutProper: 499.63, cutExpected: 494.77, cutBold: 487.40, pctProper: 1.69, pctExpected: 3.05, pctBold: 5.62, quota: 16, pastPass: [3.94, 2.81, 4.08, 3.61, 4.85], past70: [2.79, 2.46, 3.69, 3.19, 3.49] },
  { id: "SGU-수학과-나", univ: "서강대학교", shortUniv: "서강대", univType: "서강대", major: "수학과", group: "나", status: "예상점수 이상", suneung: 496.83, naesin: 0.00, myScore: 496.83, myPct: 2.386, rank: 11128, cutProper: 498.31, cutExpected: 495.30, cutBold: 490.61, pctProper: 1.98, pctExpected: 2.86, pctBold: 4.41, quota: 17, pastPass: [3.10, 3.56, 3.52, 3.19, 3.42], past70: [2.83, 2.57, 2.94, 2.96, 2.64] },
  { id: "SGU-영문학부-나", univ: "서강대학교", shortUniv: "서강대", univType: "서강대", major: "영문학부", group: "나", status: "예상점수 이상", suneung: 496.83, naesin: 0.00, myScore: 496.83, myPct: 2.386, rank: 11128, cutProper: 497.08, cutExpected: 494.80, cutBold: 492.29, pctProper: 2.33, pctExpected: 3.03, pctBold: 3.81, quota: 27, pastPass: [3.22, 3.73, 4.26, 4.52, 4.32], past70: [2.82, 3.52, 3.99, 4.07, 4.24] },
  { id: "SGU-유럽문화학과-나", univ: "서강대학교", shortUniv: "서강대", univType: "서강대", major: "유럽문화학과", group: "나", status: "예상점수 이상", suneung: 496.83, naesin: 0.00, myScore: 496.83, myPct: 2.386, rank: 11128, cutProper: 496.84, cutExpected: 494.23, cutBold: 491.23, pctProper: 2.43, pctExpected: 3.23, pctBold: 4.12, quota: 18, pastPass: [2.95, 3.38, 4.39, 4.29, 4.67], past70: [2.94, 3.36, 4.15, 4.21, 4.63] },
  { id: "SGU-인공지능학과-나", univ: "서강대학교", shortUniv: "서강대", univType: "서강대", major: "인공지능학과", group: "나", status: "예상점수 이상", suneung: 496.83, naesin: 0.00, myScore: 496.83, myPct: 2.386, rank: 11128, cutProper: 498.90, cutExpected: 496.07, cutBold: 489.91, pctProper: 1.84, pctExpected: 2.64, pctBold: 4.68, quota: 10, pastPass: [2.55, 3.66, 2.31, 3.13, null], past70: [1.74, 3.05, 2.03, 2.54, null] },
  { id: "SGU-인문학부-나", univ: "서강대학교", shortUniv: "서강대", univType: "서강대", major: "인문학부", group: "나", status: "예상점수 이상", suneung: 496.83, naesin: 0.00, myScore: 496.83, myPct: 2.386, rank: 11128, cutProper: 496.93, cutExpected: 494.64, cutBold: 492.26, pctProper: 2.40, pctExpected: 3.11, pctBold: 3.82, quota: 37, pastPass: [3.22, 4.32, 4.01, 4.17, 4.66], past70: [2.94, 3.28, 3.92, 4.00, 4.36] },
  { id: "SGU-자유전공학부(AI기반)-다", univ: "서강대학교", shortUniv: "서강대", univType: "서강대", major: "자유전공학부(AI기반)", group: "다", status: "예상점수 이상", suneung: 496.83, naesin: 0.00, myScore: 496.83, myPct: 2.386, rank: 11128, cutProper: 500.05, cutExpected: 496.34, cutBold: 493.08, pctProper: 1.59, pctExpected: 2.52, pctBold: 3.56, quota: 36, pastPass: [2.33, 2.80, null, null, null], past70: [1.89, 2.52, null, null, null] },
  { id: "SGU-자유전공학부(SCIENCE기반)-다", univ: "서강대학교", shortUniv: "서강대", univType: "서강대", major: "자유전공학부(SCIENCE기반)", group: "다", status: "예상점수 이상", suneung: 496.83, naesin: 0.00, myScore: 496.83, myPct: 2.386, rank: 11128, cutProper: 500.15, cutExpected: 496.23, cutBold: 492.66, pctProper: 1.57, pctExpected: 2.56, pctBold: 3.68, quota: 25, pastPass: [2.17, 3.21, null, null, null], past70: [1.98, 2.91, null, null, null] },
  { id: "SGU-전자공학과-나", univ: "서강대학교", shortUniv: "서강대", univType: "서강대", major: "전자공학과", group: "나", status: "예상점수 이상", suneung: 496.83, naesin: 0.00, myScore: 496.83, myPct: 2.386, rank: 11128, cutProper: 499.76, cutExpected: 496.19, cutBold: 489.91, pctProper: 1.65, pctExpected: 2.58, pctBold: 4.68, quota: 24, pastPass: [2.26, 3.56, 3.24, 2.01, 3.20], past70: [1.65, 3.05, 2.15, 1.94, 2.39] },
  { id: "SGU-중국문화학과-나", univ: "서강대학교", shortUniv: "서강대", univType: "서강대", major: "중국문화학과", group: "나", status: "예상점수 이상", suneung: 496.83, naesin: 0.00, myScore: 496.83, myPct: 2.386, rank: 11128, cutProper: 497.10, cutExpected: 494.82, cutBold: 491.73, pctProper: 2.33, pctExpected: 3.02, pctBold: 3.97, quota: 13, pastPass: [3.22, 3.32, 4.58, 4.24, 4.77], past70: [3.06, 3.21, 4.28, 4.17, 4.71] },
  { id: "SGU-지식융합미디어학부-나", univ: "서강대학교", shortUniv: "서강대", univType: "서강대", major: "지식융합미디어학부", group: "나", status: "예상점수 이상", suneung: 496.83, naesin: 0.00, myScore: 496.83, myPct: 2.386, rank: 11128, cutProper: 497.57, cutExpected: 495.21, cutBold: 493.17, pctProper: 2.24, pctExpected: 2.89, pctBold: 3.53, quota: 28, pastPass: [3.37, 3.94, 3.56, 3.59, 3.77], past70: [2.64, 3.14, 3.41, 3.43, 3.54] },
  { id: "SGU-화학과-나", univ: "서강대학교", shortUniv: "서강대", univType: "서강대", major: "화학과", group: "나", status: "예상점수 이상", suneung: 496.83, naesin: 0.00, myScore: 496.83, myPct: 2.386, rank: 11128, cutProper: 498.97, cutExpected: 496.20, cutBold: 493.68, pctProper: 1.81, pctExpected: 2.57, pctBold: 3.36, quota: 17, pastPass: [2.59, 3.66, 3.25, 3.10, 3.16], past70: [2.29, 3.05, 3.01, 2.96, 2.96] },
  { id: "SKKU-건축학과-수시이월", univ: "성균관대학교", shortUniv: "성균관대", univType: "성균관", major: "건축학과", group: "수시이월", status: "예상점수 이상", suneung: 962.75, naesin: 0.00, myScore: 962.75, myPct: 2.094, rank: 9763, cutProper: 967.04, cutExpected: 955.35, cutBold: 941.06, pctProper: 1.73, pctExpected: 2.84, pctBold: 4.26, quota: 0, pastPass: [null, null, null, null, 4.72], past70: [null, null, null, null, 4.72] },
  { id: "SKKU-공학계열-나", univ: "성균관대학교", shortUniv: "성균관대", univType: "성균관", major: "공학계열", group: "나", status: "예상점수 이상", suneung: 958.75, naesin: 0.00, myScore: 958.75, myPct: 2.299, rank: 10718, cutProper: 964.28, cutExpected: 956.09, cutBold: 945.74, pctProper: 1.82, pctExpected: 2.50, pctBold: 3.52, quota: 272, pastPass: [2.52, 2.85, 2.78, 3.41, 3.79], past70: [2.21, 2.28, 2.63, 3.03, 3.14] },
  { id: "SKKU-글로벌경영학과-다", univ: "성균관대학교", shortUniv: "성균관대", univType: "성균관", major: "글로벌경영학과", group: "다", status: "예상점수 이상", suneung: 657.02, naesin: 0.00, myScore: 657.02, myPct: 1.785, rank: 8293, cutProper: 661.77, cutExpected: 656.61, cutBold: 650.76, pctProper: 1.18, pctExpected: 1.87, pctBold: 3.08, quota: 44, pastPass: [1.72, 1.87, 2.70, 3.21, 4.40], past70: [1.62, 1.74, 2.38, 3.16, 2.64] },
  { id: "SKKU-글로벌경제학과-다", univ: "성균관대학교", shortUniv: "성균관대", univType: "성균관", major: "글로벌경제학과", group: "다", status: "예상점수 이상", suneung: 655.56, naesin: 0.00, myScore: 655.56, myPct: 2.053, rank: 9553, cutProper: 657.98, cutExpected: 654.09, cutBold: 649.00, pctProper: 1.73, pctExpected: 2.32, pctBold: 3.36, quota: 30, pastPass: [2.42, 5.32, 3.43, 3.45, 3.26], past70: [2.04, 3.39, 2.95, 3.04, 3.09] },
  { id: "SKKU-글로벌리더학부-나", univ: "성균관대학교", shortUniv: "성균관대", univType: "성균관", major: "글로벌리더학부", group: "나", status: "예상점수 이상", suneung: 962.75, naesin: 0.00, myScore: 962.75, myPct: 1.887, rank: 8798, cutProper: 964.53, cutExpected: 958.23, cutBold: 953.18, pctProper: 1.78, pctExpected: 2.35, pctBold: 2.86, quota: 23, pastPass: [3.27, 3.16, 2.92, 3.25, 4.00], past70: [2.60, 2.54, 2.56, 3.19, 2.95] },
  { id: "SKKU-바이오신약규제과학과-나", univ: "성균관대학교", shortUniv: "성균관대", univType: "성균관", major: "바이오신약규제과학과", group: "나", status: "예상점수 이상", suneung: 962.75, naesin: 0.00, myScore: 962.75, myPct: 2.094, rank: 9763, cutProper: 966.88, cutExpected: 955.18, cutBold: 940.89, pctProper: 1.74, pctExpected: 2.86, pctBold: 4.28, quota: 16, pastPass: [2.23, null, null, null, null], past70: [1.64, null, null, null, null] },
  { id: "EWHA-간호학부-다", univ: "이화여자대학교", shortUniv: "이화여대", univType: "이화여", major: "간호학부", group: "다", status: "예상점수 이상", suneung: 950.85, naesin: 0.00, myScore: 950.85, myPct: 3.137, rank: 14628, cutProper: 952.90, cutExpected: 945.57, cutBold: 938.53, pctProper: 2.82, pctExpected: 4.01, pctBold: 5.36, quota: 29, pastPass: [4.39, 5.33, 6.47, 6.66, 6.73], past70: [3.83, 4.71, 6.15, 5.94, 6.31] },
  { id: "EWHA-뇌인지과학부/자연-나", univ: "이화여자대학교", shortUniv: "이화여대", univType: "이화여", major: "뇌인지과학부/자연", group: "나", status: "예상점수 이상", suneung: 950.85, naesin: 0.00, myScore: 950.85, myPct: 3.032, rank: 14139, cutProper: 951.41, cutExpected: 944.36, cutBold: 933.74, pctProper: 3.02, pctExpected: 4.15, pctBold: 6.14, quota: 16, pastPass: [3.28, 4.57, 5.15, 7.47, 11.85], past70: [2.73, 4.02, 4.45, 6.29, 9.96] },
  { id: "EWHA-융합전자반도체공학부(지능형반도체공학)-나", univ: "이화여자대학교", shortUniv: "이화여대", univType: "이화여", major: "융합전자반도체공학부(지능형반도체공학)", group: "나", status: "예상점수 이상", suneung: 950.85, naesin: 0.00, myScore: 950.85, myPct: 3.032, rank: 14139, cutProper: 951.70, cutExpected: 942.74, cutBold: 932.52, pctProper: 2.99, pctExpected: 4.43, pctBold: 6.44, quota: 37, pastPass: [4.44, 6.84, 6.10, null, null], past70: [3.83, 5.94, 5.46, null, null] },
  { id: "EWHA-인공지능데이터사이언스학부/자연-다", univ: "이화여자대학교", shortUniv: "이화여대", univType: "이화여", major: "인공지능데이터사이언스학부/자연", group: "다", status: "예상점수 이상", suneung: 950.85, naesin: 0.00, myScore: 950.85, myPct: 3.032, rank: 14139, cutProper: 952.26, cutExpected: 944.48, cutBold: 937.46, pctProper: 2.87, pctExpected: 4.12, pctBold: 5.45, quota: 51, pastPass: [4.54, 4.80, null, null, 6.08], past70: [3.90, 4.15, null, null, 5.28] },
  { id: "CAU-AI학과-가", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "AI학과", group: "가", status: "예상점수 이상", suneung: 679.13, naesin: 100.00, myScore: 779.13, myPct: 2.867, rank: 13366, cutProper: 783.42, cutExpected: 778.11, cutBold: 774.01, pctProper: 2.11, pctExpected: 3.08, pctBold: 4.02, quota: 19, pastPass: [4.26, 3.64, 3.98, 3.64, 4.05], past70: [4.10, 3.38, 3.44, 3.52, 3.88] },
  { id: "CAU-건축학부-나", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "건축학부", group: "나", status: "예상점수 이상", suneung: 679.13, naesin: 100.00, myScore: 779.13, myPct: 2.867, rank: 13366, cutProper: 779.96, cutExpected: 775.46, cutBold: 770.67, pctProper: 2.70, pctExpected: 3.61, pctBold: 4.84, quota: 35, pastPass: [4.07, 4.84, 4.73, 5.12, null], past70: [3.71, 4.29, 4.67, 4.87, null] },
  { id: "CAU-기계공학부-가", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "기계공학부", group: "가", status: "예상점수 이상", suneung: 679.13, naesin: 100.00, myScore: 779.13, myPct: 2.867, rank: 13366, cutProper: 782.17, cutExpected: 776.72, cutBold: 772.52, pctProper: 2.32, pctExpected: 3.37, pctBold: 4.32, quota: 70, pastPass: [3.32, 4.20, 4.34, 4.76, 4.14], past70: [2.97, 3.52, 4.19, 4.34, 4.03] },
  { id: "CAU-물리학과-나", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "물리학과", group: "나", status: "예상점수 이상", suneung: 679.13, naesin: 100.00, myScore: 779.13, myPct: 2.867, rank: 13366, cutProper: 781.16, cutExpected: 776.01, cutBold: 769.50, pctProper: 2.52, pctExpected: 3.47, pctBold: 5.07, quota: 16, pastPass: [3.74, 5.78, 4.71, 4.78, null], past70: [3.43, 4.06, 4.53, 4.45, null] },
  { id: "CAU-사회기반시스템공학부(도시시스템공학)-나", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "사회기반시스템공학부(도시시스템공학)", group: "나", status: "예상점수 이상", suneung: 679.13, naesin: 100.00, myScore: 779.13, myPct: 2.867, rank: 13366, cutProper: 780.16, cutExpected: 775.80, cutBold: 758.89, pctProper: 2.66, pctExpected: 3.54, pctBold: 8.13, quota: 12, pastPass: [3.29, 14.35, 5.07, 4.73, null], past70: [3.15, 13.63, 4.38, 4.47, null] },
  { id: "CAU-산업보안학과/자연-나", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "산업보안학과/자연", group: "나", status: "예상점수 이상", suneung: 679.13, naesin: 100.00, myScore: 779.13, myPct: 2.867, rank: 13366, cutProper: 783.28, cutExpected: 777.99, cutBold: 772.54, pctProper: 2.12, pctExpected: 3.11, pctBold: 4.31, quota: 28, pastPass: [3.88, 4.72, 3.44, 3.90, 3.95], past70: [2.94, 4.40, 3.29, 3.73, 3.75] },
  { id: "CAU-생명과학과-가", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "생명과학과", group: "가", status: "예상점수 이상", suneung: 679.13, naesin: 100.00, myScore: 779.13, myPct: 2.867, rank: 13366, cutProper: 782.67, cutExpected: 777.00, cutBold: 772.51, pctProper: 2.25, pctExpected: 3.30, pctBold: 4.33, quota: 19, pastPass: [3.35, 4.59, 4.27, 4.68, null], past70: [3.24, 3.54, 4.06, 4.49, null] },
  { id: "CAU-소프트웨어학부-다", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "소프트웨어학부", group: "다", status: "예상점수 이상", suneung: 679.13, naesin: 100.00, myScore: 779.13, myPct: 2.867, rank: 13366, cutProper: 783.66, cutExpected: 778.39, cutBold: 774.67, pctProper: 2.06, pctExpected: 3.00, pctBold: 3.81, quota: 86, pastPass: [2.84, 3.37, 3.44, 4.29, 3.66], past70: [2.69, 3.09, 3.02, 3.95, 3.37] },
  { id: "CAU-수학과-가", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "수학과", group: "가", status: "예상점수 이상", suneung: 679.13, naesin: 100.00, myScore: 779.13, myPct: 2.867, rank: 13366, cutProper: 780.44, cutExpected: 775.86, cutBold: 771.03, pctProper: 2.63, pctExpected: 3.51, pctBold: 4.70, quota: 16, pastPass: [3.95, 4.06, 4.73, 4.57, null], past70: [3.32, 3.51, 4.60, 4.45, null] },
  { id: "CAU-에너지시스템공학부-나", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "에너지시스템공학부", group: "나", status: "예상점수 이상", suneung: 679.13, naesin: 100.00, myScore: 779.13, myPct: 2.867, rank: 13366, cutProper: 779.99, cutExpected: 775.56, cutBold: 758.68, pctProper: 2.70, pctExpected: 3.60, pctBold: 8.18, quota: 33, pastPass: [4.49, 6.66, 3.96, 4.11, null], past70: [3.24, 4.05, 3.87, 3.90, null] },
  { id: "CAU-융합공학부-수시이월", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "융합공학부", group: "수시이월", status: "예상점수 이상", suneung: 679.13, naesin: 100.00, myScore: 779.13, myPct: 2.867, rank: 13366, cutProper: 783.63, cutExpected: 778.35, cutBold: 774.57, pctProper: 2.06, pctExpected: 3.01, pctBold: 3.84, quota: 0, pastPass: [null, null, 3.76, 4.79, null], past70: [null, null, 3.65, 4.47, null] },
  { id: "CAU-창의ICT공과대학-다", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "창의ICT공과대학", group: "다", status: "예상점수 이상", suneung: 679.13, naesin: 100.00, myScore: 779.13, myPct: 2.867, rank: 13366, cutProper: 783.67, cutExpected: 778.41, cutBold: 774.69, pctProper: 2.06, pctExpected: 3.00, pctBold: 3.80, quota: 150, pastPass: [2.79, 3.24, null, null, 3.62], past70: [2.55, 3.01, null, null, 3.42] },
  { id: "CAU-화학공학과-가", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "화학공학과", group: "가", status: "예상점수 이상", suneung: 679.13, naesin: 100.00, myScore: 779.13, myPct: 2.867, rank: 13366, cutProper: 781.88, cutExpected: 776.63, cutBold: 767.99, pctProper: 2.34, pctExpected: 3.39, pctBold: 5.44, quota: 33, pastPass: [3.95, 6.79, 3.90, 3.93, 4.46], past70: [3.30, 4.00, 3.88, 3.79, 4.07] },
  { id: "CAU-화학과-나", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "화학과", group: "나", status: "예상점수 이상", suneung: 679.13, naesin: 100.00, myScore: 779.13, myPct: 2.867, rank: 13366, cutProper: 782.32, cutExpected: 776.79, cutBold: 772.80, pctProper: 2.30, pctExpected: 3.36, pctBold: 4.28, quota: 16, pastPass: [3.47, 3.59, 4.65, 4.51, null], past70: [3.12, 3.41, 4.64, 4.39, null] },
  { id: "HYU-간호학과-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "간호학과", group: "가", status: "예상점수 이상", suneung: 840.98, naesin: 0.00, myScore: 840.98, myPct: 2.474, rank: 11537, cutProper: 842.83, cutExpected: 835.68, cutBold: 829.76, pctProper: 2.22, pctExpected: 3.28, pctBold: 4.54, quota: 13, pastPass: [3.89, 3.61, 4.75, 4.08, 4.46], past70: [3.11, 3.39, 3.99, 3.83, 3.74] },
  { id: "HYU-건설환경공학과-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "건설환경공학과", group: "가", status: "예상점수 이상", suneung: 840.98, naesin: 0.00, myScore: 840.98, myPct: 2.718, rank: 12673, cutProper: 847.45, cutExpected: 840.28, cutBold: 835.20, pctProper: 1.86, pctExpected: 2.87, pctBold: 3.72, quota: 22, pastPass: [3.95, 3.16, 3.59, 3.49, 3.54], past70: [3.25, 2.92, 3.52, 3.36, 3.38] },
  { id: "HYU-경영학부-나", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "경영학부", group: "나", status: "예상점수 이상", suneung: 844.67, naesin: 0.00, myScore: 844.67, myPct: 2.448, rank: 11413, cutProper: 846.14, cutExpected: 841.47, cutBold: 835.74, pctProper: 2.20, pctExpected: 2.91, pctBold: 3.73, quota: 71, pastPass: [4.03, 4.02, 4.36, 4.10, 4.07], past70: [3.56, 3.55, 4.05, 3.92, 4.04] },
  { id: "HYU-경제금융학부-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "경제금융학부", group: "가", status: "예상점수 이상", suneung: 844.67, naesin: 0.00, myScore: 844.67, myPct: 2.448, rank: 11413, cutProper: 845.75, cutExpected: 840.81, cutBold: 833.29, pctProper: 2.26, pctExpected: 2.97, pctBold: 4.19, quota: 52, pastPass: [3.66, 3.79, 3.90, 6.97, 4.12], past70: [3.26, 3.25, 3.73, 3.96, 3.90] },
  { id: "HYU-관광학부-나", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "관광학부", group: "나", status: "예상점수 이상", suneung: 847.52, naesin: 0.00, myScore: 847.52, myPct: 2.265, rank: 10561, cutProper: 849.12, cutExpected: 844.78, cutBold: 840.21, pctProper: 2.06, pctExpected: 2.67, pctBold: 3.30, quota: 14, pastPass: [3.06, 4.04, 3.94, 4.44, 4.66], past70: [2.90, 3.50, 3.81, 4.11, 4.18] },
  { id: "HYU-교육공학과-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "교육공학과", group: "가", status: "예상점수 이상", suneung: 847.52, naesin: 0.00, myScore: 847.52, myPct: 2.265, rank: 10561, cutProper: 847.77, cutExpected: 842.83, cutBold: 837.95, pctProper: 2.27, pctExpected: 2.95, pctBold: 3.65, quota: 9, pastPass: [3.88, 4.22, 4.27, 5.19, 4.58], past70: [3.30, 3.67, 4.11, 4.28, 4.45] },
  { id: "HYU-미디어커뮤니케이션학과-나", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "미디어커뮤니케이션학과", group: "나", status: "예상점수 이상", suneung: 847.52, naesin: 0.00, myScore: 847.52, myPct: 2.265, rank: 10561, cutProper: 848.89, cutExpected: 844.66, cutBold: 835.34, pctProper: 2.09, pctExpected: 2.70, pctBold: 4.16, quota: 17, pastPass: [2.78, 4.86, 3.95, 4.08, 4.76], past70: [2.76, 4.14, 3.47, 3.86, 4.35] },
  { id: "HYU-수학교육과-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "수학교육과", group: "가", status: "예상점수 이상", suneung: 840.98, naesin: 0.00, myScore: 840.98, myPct: 2.718, rank: 12673, cutProper: 845.20, cutExpected: 838.72, cutBold: 827.23, pctProper: 2.16, pctExpected: 3.09, pctBold: 5.37, quota: 8, pastPass: [3.11, 7.57, 3.96, 3.33, 3.31], past70: [2.90, 5.00, 3.40, 3.03, 3.29] },
  { id: "HYU-스포츠매니지먼트전공-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "스포츠매니지먼트전공", group: "가", status: "예상점수 이상", suneung: 842.01, naesin: 0.00, myScore: 842.01, myPct: 2.728, rank: 12719, cutProper: 844.62, cutExpected: 840.68, cutBold: 835.46, pctProper: 2.44, pctExpected: 3.02, pctBold: 3.83, quota: 17, pastPass: [3.45, 3.65, 4.19, 4.49, 5.26], past70: [2.85, 3.17, 3.55, 3.83, 2.54] },
  { id: "HYU-식품영양학과-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "식품영양학과", group: "가", status: "예상점수 이상", suneung: 840.98, naesin: 0.00, myScore: 840.98, myPct: 2.718, rank: 12673, cutProper: 845.80, cutExpected: 838.24, cutBold: 832.26, pctProper: 2.08, pctExpected: 3.19, pctBold: 4.31, quota: 9, pastPass: [3.30, 4.26, 3.70, null, null], past70: [3.12, 2.99, 3.62, null, null] },
  { id: "HYU-의류학과-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "의류학과", group: "가", status: "예상점수 이상", suneung: 844.67, naesin: 0.00, myScore: 844.67, myPct: 2.448, rank: 11413, cutProper: 846.64, cutExpected: 839.16, cutBold: 829.61, pctProper: 2.15, pctExpected: 3.19, pctBold: 4.87, quota: 8, pastPass: [3.71, 4.40, 5.74, null, null], past70: [3.54, 3.83, 4.49, null, null] },
  { id: "HYU-정책학과-나", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "정책학과", group: "나", status: "예상점수 이상", suneung: 847.52, naesin: 0.00, myScore: 847.52, myPct: 2.265, rank: 10561, cutProper: 848.63, cutExpected: 844.08, cutBold: 836.26, pctProper: 2.13, pctExpected: 2.76, pctBold: 3.93, quota: 33, pastPass: [3.36, 4.61, 4.19, 4.81, 4.39], past70: [3.08, 3.95, 3.71, 3.85, 4.08] },
  { id: "HYU-정치외교학과-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "정치외교학과", group: "가", status: "예상점수 이상", suneung: 847.52, naesin: 0.00, myScore: 847.52, myPct: 2.265, rank: 10561, cutProper: 848.77, cutExpected: 844.54, cutBold: 836.32, pctProper: 2.11, pctExpected: 2.73, pctBold: 3.91, quota: 14, pastPass: [4.96, 4.07, 3.88, 5.61, 4.65], past70: [3.72, 3.54, 3.86, 5.35, 4.65] },
  { id: "HYU-파이낸스경영학과-나", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "파이낸스경영학과", group: "나", status: "예상점수 이상", suneung: 844.67, naesin: 0.00, myScore: 844.67, myPct: 2.448, rank: 11413, cutProper: 848.78, cutExpected: 843.62, cutBold: 832.49, pctProper: 1.86, pctExpected: 2.57, pctBold: 4.38, quota: 20, pastPass: [4.51, 3.60, 3.25, 4.12, 2.56], past70: [3.79, 3.12, 2.79, 3.02, 2.09] },
  { id: "HYU-한양인터칼리지학부-다", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "한양인터칼리지학부", group: "다", status: "예상점수 이상", suneung: 844.67, naesin: 0.00, myScore: 844.67, myPct: 2.448, rank: 11413, cutProper: 848.21, cutExpected: 840.56, cutBold: 832.66, pctProper: 1.93, pctExpected: 3.00, pctBold: 4.33, quota: 50, pastPass: [2.88, 2.51, null, null, null], past70: [2.57, 2.04, null, null, null] },
  { id: "HYU-행정학과-나", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "행정학과", group: "나", status: "예상점수 이상", suneung: 847.52, naesin: 0.00, myScore: 847.52, myPct: 2.265, rank: 10561, cutProper: 849.88, cutExpected: 845.93, cutBold: 841.28, pctProper: 1.96, pctExpected: 2.51, pctBold: 3.17, quota: 17, pastPass: [3.62, 4.70, 3.46, 4.03, 4.18], past70: [3.00, 4.08, 3.16, 3.75, 3.30] },
  // ── 소신 구간 (합격률 20~49% · 소신점수 이상 ~ 예상점수 미만) · 116개 ──
  { id: "KU-가정교육과-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "가정교육과", group: "가", status: "소신점수 이상", suneung: 643.14, naesin: 0.00, myScore: 643.14, myPct: 2.684, rank: 12514, cutProper: 651.51, cutExpected: 644.56, cutBold: 638.16, pctProper: 1.52, pctExpected: 2.50, pctBold: 3.63, quota: 8, pastPass: [2.07, 2.35, 3.50, 3.20, 7.13], past70: [2.03, 2.34, 2.89, 3.19, 3.43] },
  { id: "KU-가정교육과[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "가정교육과[교과]", group: "가", status: "소신점수 이상", suneung: 514.51, naesin: 196.00, myScore: 710.51, myPct: 2.684, rank: 12514, cutProper: 717.08, cutExpected: 711.14, cutBold: 706.36, pctProper: 1.56, pctExpected: 2.61, pctBold: 3.66, quota: 5, pastPass: [2.55, 3.36, 4.06, null, null], past70: [2.25, 2.91, 3.63, null, null] },
  { id: "KU-간호대학-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "간호대학", group: "가", status: "소신점수 이상", suneung: 643.14, naesin: 0.00, myScore: 643.14, myPct: 2.684, rank: 12514, cutProper: 651.85, cutExpected: 646.30, cutBold: 638.09, pctProper: 1.49, pctExpected: 2.19, pctBold: 3.65, quota: 14, pastPass: [2.07, 2.97, 2.59, null, null], past70: [1.86, 2.33, 2.31, null, null] },
  { id: "KU-간호대학[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "간호대학[교과]", group: "가", status: "소신점수 이상", suneung: 514.51, naesin: 196.00, myScore: 710.51, myPct: 2.684, rank: 12514, cutProper: 717.98, cutExpected: 712.25, cutBold: 705.85, pctProper: 1.43, pctExpected: 2.40, pctBold: 3.81, quota: 9, pastPass: [2.78, 3.30, 2.86, null, null], past70: [2.31, 2.78, 2.47, null, null] },
  { id: "KU-건축사회환경공학부[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "건축사회환경공학부[교과]", group: "가", status: "소신점수 이상", suneung: 514.41, naesin: 196.00, myScore: 710.41, myPct: 2.728, rank: 12719, cutProper: 719.28, cutExpected: 713.60, cutBold: 708.92, pctProper: 1.26, pctExpected: 2.12, pctBold: 3.12, quota: 13, pastPass: [2.49, 2.58, 2.87, null, null], past70: [2.08, 2.21, 2.44, null, null] },
  { id: "KU-건축학과[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "건축학과[교과]", group: "가", status: "소신점수 이상", suneung: 514.41, naesin: 196.00, myScore: 710.41, myPct: 2.728, rank: 12719, cutProper: 719.69, cutExpected: 714.04, cutBold: 706.98, pctProper: 1.21, pctExpected: 2.05, pctBold: 3.50, quota: 6, pastPass: [2.92, 2.77, 3.50, null, null], past70: [2.45, 2.33, 2.99, null, null] },
  { id: "KU-경영대학[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "경영대학[교과]", group: "가", status: "소신점수 이상", suneung: 514.51, naesin: 196.00, myScore: 710.51, myPct: 2.440, rank: 11379, cutProper: 715.86, cutExpected: 712.99, cutBold: 710.30, pctProper: 1.47, pctExpected: 1.97, pctBold: 2.54, quota: 46, pastPass: [1.81, 2.71, 2.25, null, null], past70: [1.62, 1.85, 1.97, null, null] },
  { id: "KU-경제학과-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "경제학과", group: "가", status: "소신점수 이상", suneung: 643.14, naesin: 0.00, myScore: 643.14, myPct: 2.440, rank: 11379, cutProper: 651.63, cutExpected: 646.89, cutBold: 642.55, pctProper: 1.27, pctExpected: 1.88, pctBold: 2.61, quota: 30, pastPass: [2.52, 3.62, 1.89, 2.75, 2.07], past70: [1.77, 2.19, 1.82, 2.08, 1.94] },
  { id: "KU-경제학과[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "경제학과[교과]", group: "가", status: "소신점수 이상", suneung: 514.51, naesin: 196.00, myScore: 710.51, myPct: 2.440, rank: 11379, cutProper: 715.47, cutExpected: 712.20, cutBold: 709.70, pctProper: 1.56, pctExpected: 2.15, pctBold: 2.68, quota: 18, pastPass: [2.16, 2.78, 2.40, null, null], past70: [1.90, 2.76, 2.07, null, null] },
  { id: "KU-교육학과-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "교육학과", group: "가", status: "소신점수 이상", suneung: 643.14, naesin: 0.00, myScore: 643.14, myPct: 2.440, rank: 11379, cutProper: 649.76, cutExpected: 646.28, cutBold: 642.77, pctProper: 1.50, pctExpected: 1.96, pctBold: 2.57, quota: 12, pastPass: [2.44, 2.60, 2.57, 2.82, 3.06], past70: [1.96, 2.45, 2.41, 2.76, 2.84] },
  { id: "KU-교육학과[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "교육학과[교과]", group: "가", status: "소신점수 이상", suneung: 514.51, naesin: 196.00, myScore: 710.51, myPct: 2.440, rank: 11379, cutProper: 715.31, cutExpected: 711.89, cutBold: 708.37, pctProper: 1.58, pctExpected: 2.20, pctBold: 2.97, quota: 7, pastPass: [3.38, 5.00, 3.36, null, null], past70: [3.16, 4.50, 2.95, null, null] },
  { id: "KU-국어교육과[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "국어교육과[교과]", group: "가", status: "소신점수 이상", suneung: 514.51, naesin: 196.00, myScore: 710.51, myPct: 2.440, rank: 11379, cutProper: 715.46, cutExpected: 711.97, cutBold: 709.53, pctProper: 1.57, pctExpected: 2.18, pctBold: 2.72, quota: 7, pastPass: [2.80, 4.07, 3.62, null, null], past70: [2.36, 2.95, 3.19, null, null] },
  { id: "KU-국어국문학과-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "국어국문학과", group: "가", status: "소신점수 이상", suneung: 643.14, naesin: 0.00, myScore: 643.14, myPct: 2.440, rank: 11379, cutProper: 649.16, cutExpected: 646.03, cutBold: 641.48, pctProper: 1.58, pctExpected: 2.05, pctBold: 2.77, quota: 12, pastPass: [1.92, 2.22, 2.69, 3.02, 4.03], past70: [1.81, 2.12, 2.64, 2.87, 3.13] },
  { id: "KU-국어국문학과[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "국어국문학과[교과]", group: "가", status: "소신점수 이상", suneung: 514.51, naesin: 196.00, myScore: 710.51, myPct: 2.440, rank: 11379, cutProper: 714.65, cutExpected: 711.17, cutBold: 708.63, pctProper: 1.70, pctExpected: 2.34, pctBold: 2.92, quota: 8, pastPass: [2.69, 3.07, 3.54, null, null], past70: [2.31, 2.81, 3.05, null, null] },
  { id: "KU-국제학부-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "국제학부", group: "가", status: "소신점수 이상", suneung: 643.14, naesin: 0.00, myScore: 643.14, myPct: 2.440, rank: 11379, cutProper: 648.54, cutExpected: 645.03, cutBold: 641.30, pctProper: 1.68, pctExpected: 2.17, pctBold: 2.80, quota: 5, pastPass: [1.64, 3.25, 3.05, null, 4.40], past70: [1.62, 2.53, 2.54, null, 4.18] },
  { id: "KU-국제학부[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "국제학부[교과]", group: "가", status: "소신점수 이상", suneung: 514.51, naesin: 196.00, myScore: 710.51, myPct: 2.440, rank: 11379, cutProper: 714.29, cutExpected: 710.79, cutBold: 707.16, pctProper: 1.75, pctExpected: 2.45, pctBold: 3.19, quota: 3, pastPass: [2.81, 4.17, null, null, null], past70: [2.58, 4.17, null, null, null] },
  { id: "KU-기계공학부[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "기계공학부[교과]", group: "가", status: "소신점수 이상", suneung: 514.41, naesin: 196.00, myScore: 710.41, myPct: 2.728, rank: 12719, cutProper: 721.67, cutExpected: 716.32, cutBold: 707.87, pctProper: 0.99, pctExpected: 1.65, pctBold: 3.29, quota: 19, pastPass: [4.64, 1.92, 2.18, null, null], past70: [1.43, 1.90, 1.82, null, null] },
  { id: "KU-노어노문학과-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "노어노문학과", group: "가", status: "소신점수 이상", suneung: 643.14, naesin: 0.00, myScore: 643.14, myPct: 2.440, rank: 11379, cutProper: 648.03, cutExpected: 644.79, cutBold: 641.97, pctProper: 1.73, pctExpected: 2.21, pctBold: 2.71, quota: 8, pastPass: [2.42, 2.73, 3.04, 3.37, 3.96], past70: [2.34, 2.53, 2.97, 3.30, 3.64] },
  { id: "KU-데이터과학과[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "데이터과학과[교과]", group: "가", status: "소신점수 이상", suneung: 514.41, naesin: 196.00, myScore: 710.41, myPct: 2.728, rank: 12719, cutProper: 721.61, cutExpected: 716.06, cutBold: 708.48, pctProper: 1.00, pctExpected: 1.68, pctBold: 3.21, quota: 5, pastPass: [3.10, 2.28, 3.24, null, null], past70: [2.58, 1.90, 2.75, null, null] },
  { id: "KU-독어독문학과-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "독어독문학과", group: "가", status: "소신점수 이상", suneung: 643.14, naesin: 0.00, myScore: 643.14, myPct: 2.440, rank: 11379, cutProper: 648.64, cutExpected: 645.43, cutBold: 642.10, pctProper: 1.66, pctExpected: 2.14, pctBold: 2.68, quota: 8, pastPass: [2.18, 2.80, 2.94, 3.34, 3.99], past70: [2.09, 2.37, 2.89, 3.19, 3.87] },
  { id: "KU-독어독문학과[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "독어독문학과[교과]", group: "가", status: "소신점수 이상", suneung: 514.51, naesin: 196.00, myScore: 710.51, myPct: 2.440, rank: 11379, cutProper: 714.26, cutExpected: 710.89, cutBold: 706.86, pctProper: 1.76, pctExpected: 2.43, pctBold: 3.27, quota: 5, pastPass: [3.50, 5.19, 3.62, null, null], past70: [2.96, 3.27, 3.19, null, null] },
  { id: "KU-물리학과[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "물리학과[교과]", group: "가", status: "소신점수 이상", suneung: 514.41, naesin: 196.00, myScore: 710.41, myPct: 2.728, rank: 12719, cutProper: 720.89, cutExpected: 715.28, cutBold: 707.85, pctProper: 1.10, pctExpected: 1.84, pctBold: 3.29, quota: 7, pastPass: [2.41, 2.40, 2.42, null, null], past70: [1.81, 2.02, 2.03, null, null] },
  { id: "KU-미디어학부[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "미디어학부[교과]", group: "가", status: "소신점수 이상", suneung: 514.51, naesin: 196.00, myScore: 710.51, myPct: 2.440, rank: 11379, cutProper: 715.51, cutExpected: 712.00, cutBold: 708.90, pctProper: 1.56, pctExpected: 2.17, pctBold: 2.83, quota: 8, pastPass: [2.84, 3.07, 2.79, null, null], past70: [1.90, 2.73, 2.29, null, null] },
  { id: "KU-바이오시스템의과학부-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "바이오시스템의과학부", group: "가", status: "소신점수 이상", suneung: 643.02, naesin: 0.00, myScore: 643.02, myPct: 2.728, rank: 12719, cutProper: 654.89, cutExpected: 649.81, cutBold: 640.19, pctProper: 1.19, pctExpected: 1.72, pctBold: 3.25, quota: 16, pastPass: [4.11, 2.26, 1.98, 2.72, 2.21], past70: [2.28, 1.70, 1.92, 2.08, 1.92] },
  { id: "KU-바이오시스템의과학부[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "바이오시스템의과학부[교과]", group: "가", status: "소신점수 이상", suneung: 514.41, naesin: 196.00, myScore: 710.41, myPct: 2.728, rank: 12719, cutProper: 719.74, cutExpected: 714.19, cutBold: 708.20, pctProper: 1.21, pctExpected: 2.02, pctBold: 3.25, quota: 9, pastPass: [3.29, 2.36, 2.40, null, null], past70: [2.81, 1.96, 2.02, null, null] },
  { id: "KU-바이오의공학부-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "바이오의공학부", group: "가", status: "소신점수 이상", suneung: 643.02, naesin: 0.00, myScore: 643.02, myPct: 2.728, rank: 12719, cutProper: 654.64, cutExpected: 649.63, cutBold: 640.34, pctProper: 1.21, pctExpected: 1.76, pctBold: 3.24, quota: 19, pastPass: [4.37, 3.37, 1.80, 2.30, 2.40], past70: [1.55, 2.26, 1.76, 1.84, 1.86] },
  { id: "KU-바이오의공학부[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "바이오의공학부[교과]", group: "가", status: "소신점수 이상", suneung: 514.41, naesin: 196.00, myScore: 710.41, myPct: 2.728, rank: 12719, cutProper: 720.31, cutExpected: 714.55, cutBold: 710.21, pctProper: 1.15, pctExpected: 1.95, pctBold: 2.81, quota: 12, pastPass: [2.06, 3.21, 2.31, null, null], past70: [1.77, 2.68, 1.92, null, null] },
  { id: "KU-보건정책관리학부-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "보건정책관리학부", group: "가", status: "소신점수 이상", suneung: 643.14, naesin: 0.00, myScore: 643.14, myPct: 2.440, rank: 11379, cutProper: 648.96, cutExpected: 645.99, cutBold: 640.81, pctProper: 1.60, pctExpected: 2.07, pctBold: 2.92, quota: 17, pastPass: [2.74, 3.16, 2.36, 2.75, 4.89], past70: [1.88, 2.08, 2.24, 2.69, 2.55] },
  { id: "KU-보건정책관리학부[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "보건정책관리학부[교과]", group: "가", status: "소신점수 이상", suneung: 514.51, naesin: 196.00, myScore: 710.51, myPct: 2.440, rank: 11379, cutProper: 714.77, cutExpected: 711.12, cutBold: 708.06, pctProper: 1.68, pctExpected: 2.36, pctBold: 3.01, quota: 11, pastPass: [2.71, 2.95, 2.95, null, null], past70: [2.51, 2.58, 2.54, null, null] },
  { id: "KU-보건환경융합과학부[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "보건환경융합과학부[교과]", group: "가", status: "소신점수 이상", suneung: 514.41, naesin: 196.00, myScore: 710.41, myPct: 2.728, rank: 12719, cutProper: 719.97, cutExpected: 714.36, cutBold: 707.15, pctProper: 1.19, pctExpected: 1.98, pctBold: 3.46, quota: 16, pastPass: [2.53, 2.66, 2.74, null, null], past70: [2.10, 2.28, 2.34, null, null] },
  { id: "KU-불어불문학과-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "불어불문학과", group: "가", status: "소신점수 이상", suneung: 643.14, naesin: 0.00, myScore: 643.14, myPct: 2.440, rank: 11379, cutProper: 646.77, cutExpected: 643.61, cutBold: 634.12, pctProper: 1.90, pctExpected: 2.43, pctBold: 4.13, quota: 9, pastPass: [2.13, 6.41, 3.17, 3.83, 3.63], past70: [2.09, 3.56, 2.90, 3.22, 3.43] },
  { id: "KU-사이버국방학과-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "사이버국방학과", group: "가", status: "소신점수 이상", suneung: 514.41, naesin: 0.00, myScore: 514.41, myPct: 2.728, rank: 12719, cutProper: 524.97, cutExpected: 516.58, cutBold: 507.60, pctProper: 1.08, pctExpected: 2.35, pctBold: 4.49, quota: 20, pastPass: [3.67, 2.84, 5.41, 3.92, 2.12], past70: [2.76, 2.39, 3.00, 3.38, 2.12] },
  { id: "KU-사학과-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "사학과", group: "가", status: "소신점수 이상", suneung: 643.14, naesin: 0.00, myScore: 643.14, myPct: 2.440, rank: 11379, cutProper: 648.61, cutExpected: 645.16, cutBold: 642.16, pctProper: 1.66, pctExpected: 2.15, pctBold: 2.67, quota: 10, pastPass: [2.08, 2.95, 2.92, 3.00, 4.20], past70: [1.92, 2.81, 2.65, 2.92, 3.60] },
  { id: "KU-사학과[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "사학과[교과]", group: "가", status: "소신점수 이상", suneung: 514.51, naesin: 196.00, myScore: 710.51, myPct: 2.440, rank: 11379, cutProper: 714.24, cutExpected: 710.86, cutBold: 706.46, pctProper: 1.76, pctExpected: 2.44, pctBold: 3.33, quota: 6, pastPass: [3.32, 3.03, 3.54, null, null], past70: [3.24, 2.82, 3.02, null, null] },
  { id: "KU-사회학과-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "사회학과", group: "가", status: "소신점수 이상", suneung: 643.14, naesin: 0.00, myScore: 643.14, myPct: 2.440, rank: 11379, cutProper: 650.60, cutExpected: 647.69, cutBold: 643.03, pctProper: 1.38, pctExpected: 1.79, pctBold: 2.50, quota: 17, pastPass: [1.81, 2.92, 2.29, 3.63, 2.64], past70: [1.72, 2.32, 2.25, 2.80, 2.56] },
  { id: "KU-사회학과[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "사회학과[교과]", group: "가", status: "소신점수 이상", suneung: 514.51, naesin: 196.00, myScore: 710.51, myPct: 2.440, rank: 11379, cutProper: 715.77, cutExpected: 712.80, cutBold: 710.20, pctProper: 1.51, pctExpected: 2.06, pctBold: 2.58, quota: 11, pastPass: [2.46, 3.45, 2.98, null, null], past70: [2.09, 2.54, 2.59, null, null] },
  { id: "KU-산업경영공학부-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "산업경영공학부", group: "가", status: "소신점수 이상", suneung: 643.02, naesin: 0.00, myScore: 643.02, myPct: 2.728, rank: 12719, cutProper: 656.29, cutExpected: 651.73, cutBold: 640.16, pctProper: 1.07, pctExpected: 1.52, pctBold: 3.25, quota: 10, pastPass: [1.78, 5.28, 1.70, 1.74, 3.09], past70: [1.38, 4.66, 1.64, 1.71, 1.75] },
  { id: "KU-산업경영공학부[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "산업경영공학부[교과]", group: "가", status: "소신점수 이상", suneung: 514.41, naesin: 196.00, myScore: 710.41, myPct: 2.728, rank: 12719, cutProper: 721.61, cutExpected: 716.07, cutBold: 707.62, pctProper: 1.00, pctExpected: 1.67, pctBold: 3.36, quota: 7, pastPass: [3.21, 2.36, 2.11, null, null], past70: [2.74, 1.96, 1.77, null, null] },
  { id: "KU-생명공학부-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "생명공학부", group: "가", status: "소신점수 이상", suneung: 643.02, naesin: 0.00, myScore: 643.02, myPct: 2.728, rank: 12719, cutProper: 653.22, cutExpected: 647.85, cutBold: 642.76, pctProper: 1.37, pctExpected: 2.00, pctBold: 2.81, quota: 24, pastPass: [2.24, 3.14, 2.66, 2.23, 2.87], past70: [1.87, 1.78, 1.72, 1.74, 1.82] },
  { id: "KU-생명공학부[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "생명공학부[교과]", group: "가", status: "소신점수 이상", suneung: 514.41, naesin: 196.00, myScore: 710.41, myPct: 2.728, rank: 12719, cutProper: 719.08, cutExpected: 713.50, cutBold: 707.00, pctProper: 1.29, pctExpected: 2.15, pctBold: 3.50, quota: 15, pastPass: [2.14, 2.91, 2.38, null, null], past70: [1.85, 2.46, 1.98, null, null] },
  { id: "KU-생명과학부[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "생명과학부[교과]", group: "가", status: "소신점수 이상", suneung: 514.41, naesin: 196.00, myScore: 710.41, myPct: 2.728, rank: 12719, cutProper: 721.46, cutExpected: 715.86, cutBold: 708.66, pctProper: 1.03, pctExpected: 1.72, pctBold: 3.17, quota: 14, pastPass: [2.27, 2.39, 2.45, null, null], past70: [1.93, 2.00, 2.05, null, null] },
  { id: "KU-서어서문학과-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "서어서문학과", group: "가", status: "소신점수 이상", suneung: 643.14, naesin: 0.00, myScore: 643.14, myPct: 2.440, rank: 11379, cutProper: 646.92, cutExpected: 643.67, cutBold: 638.99, pctProper: 1.88, pctExpected: 2.41, pctBold: 3.18, quota: 10, pastPass: [3.03, 4.59, 3.04, 3.20, 3.38], past70: [2.10, 2.67, 2.82, 3.11, 3.27] },
  { id: "KU-수학교육과-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "수학교육과", group: "가", status: "소신점수 이상", suneung: 643.02, naesin: 0.00, myScore: 643.02, myPct: 2.728, rank: 12719, cutProper: 653.23, cutExpected: 647.85, cutBold: 639.02, pctProper: 1.37, pctExpected: 2.00, pctBold: 3.44, quota: 8, pastPass: [2.32, 4.29, 2.07, 3.90, 2.01], past70: [1.85, 2.01, 2.07, 2.28, 1.82] },
  { id: "KU-수학교육과[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "수학교육과[교과]", group: "가", status: "소신점수 이상", suneung: 514.41, naesin: 196.00, myScore: 710.41, myPct: 2.728, rank: 12719, cutProper: 719.08, cutExpected: 713.50, cutBold: 705.81, pctProper: 1.29, pctExpected: 2.15, pctBold: 3.83, quota: 5, pastPass: [2.71, 2.58, 3.01, null, null], past70: [2.24, 2.21, 2.21, null, null] },
  { id: "KU-스마트보안학부-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "스마트보안학부", group: "가", status: "소신점수 이상", suneung: 643.02, naesin: 0.00, myScore: 643.02, myPct: 2.728, rank: 12719, cutProper: 656.19, cutExpected: 649.13, cutBold: 641.82, pctProper: 1.08, pctExpected: 1.83, pctBold: 3.01, quota: 12, pastPass: [2.09, 2.23, 1.57, 2.93, 2.79], past70: [1.97, 1.86, 1.48, 1.40, 1.49] },
  { id: "KU-스마트보안학부[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "스마트보안학부[교과]", group: "가", status: "소신점수 이상", suneung: 514.41, naesin: 196.00, myScore: 710.41, myPct: 2.728, rank: 12719, cutProper: 719.88, cutExpected: 714.33, cutBold: 707.71, pctProper: 1.19, pctExpected: 1.98, pctBold: 3.33, quota: 6, pastPass: [1.87, 2.44, null, null, null], past70: [1.60, 2.06, null, null, null] },
  { id: "KU-식품공학과[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "식품공학과[교과]", group: "가", status: "소신점수 이상", suneung: 514.41, naesin: 196.00, myScore: 710.41, myPct: 2.728, rank: 12719, cutProper: 720.32, cutExpected: 714.63, cutBold: 708.60, pctProper: 1.15, pctExpected: 1.94, pctBold: 3.19, quota: 6, pastPass: [2.37, 2.63, 3.12, null, null], past70: [1.99, 2.25, 2.64, null, null] },
  { id: "KU-식품자원경제학과[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "식품자원경제학과[교과]", group: "가", status: "소신점수 이상", suneung: 514.51, naesin: 196.00, myScore: 710.51, myPct: 2.440, rank: 11379, cutProper: 715.85, cutExpected: 712.98, cutBold: 710.27, pctProper: 1.47, pctExpected: 1.98, pctBold: 2.55, quota: 8, pastPass: [2.40, 3.55, 2.79, null, null], past70: [2.02, 3.08, 2.28, null, null] },
  { id: "KU-심리학부-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "심리학부", group: "가", status: "소신점수 이상", suneung: 643.14, naesin: 0.00, myScore: 643.14, myPct: 2.440, rank: 11379, cutProper: 651.27, cutExpected: 647.91, cutBold: 642.08, pctProper: 1.32, pctExpected: 1.74, pctBold: 2.68, quota: 7, pastPass: [1.81, 3.68, 2.16, 2.66, 2.50], past70: [1.64, 3.67, 2.10, 2.38, 2.22] },
  { id: "KU-심리학부[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "심리학부[교과]", group: "가", status: "소신점수 이상", suneung: 514.51, naesin: 196.00, myScore: 710.51, myPct: 2.440, rank: 11379, cutProper: 715.84, cutExpected: 712.91, cutBold: 708.93, pctProper: 1.48, pctExpected: 2.01, pctBold: 2.82, quota: 4, pastPass: [2.71, 2.22, 2.76, null, null], past70: [2.58, 2.22, 2.26, null, null] },
  { id: "KU-언어학과-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "언어학과", group: "가", status: "소신점수 이상", suneung: 643.14, naesin: 0.00, myScore: 643.14, myPct: 2.440, rank: 11379, cutProper: 647.65, cutExpected: 643.69, cutBold: 636.80, pctProper: 1.80, pctExpected: 2.41, pctBold: 3.59, quota: 6, pastPass: [2.79, 5.38, 3.64, 3.47, 2.85], past70: [2.47, 2.63, 2.97, 3.19, 2.61] },
  { id: "KU-역사교육과-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "역사교육과", group: "가", status: "소신점수 이상", suneung: 643.14, naesin: 0.00, myScore: 643.14, myPct: 2.440, rank: 11379, cutProper: 646.91, cutExpected: 643.67, cutBold: 637.24, pctProper: 1.88, pctExpected: 2.42, pctBold: 3.51, quota: 7, pastPass: [2.83, 3.68, 3.04, 3.11, 3.43], past70: [2.35, 2.58, 2.87, 2.90, 3.35] },
  { id: "KU-영어교육과-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "영어교육과", group: "가", status: "소신점수 이상", suneung: 643.14, naesin: 0.00, myScore: 643.14, myPct: 2.440, rank: 11379, cutProper: 648.79, cutExpected: 645.89, cutBold: 642.95, pctProper: 1.63, pctExpected: 2.10, pctBold: 2.52, quota: 14, pastPass: [2.34, 2.58, 2.84, 3.19, 3.11], past70: [2.15, 2.40, 2.69, 2.96, 2.92] },
  { id: "KU-영어교육과[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "영어교육과[교과]", group: "가", status: "소신점수 이상", suneung: 514.51, naesin: 196.00, myScore: 710.51, myPct: 2.440, rank: 11379, cutProper: 714.47, cutExpected: 711.00, cutBold: 707.48, pctProper: 1.72, pctExpected: 2.40, pctBold: 3.11, quota: 8, pastPass: [2.99, 2.89, 3.54, null, null], past70: [2.54, 2.49, 3.05, null, null] },
  { id: "KU-영어영문학과-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "영어영문학과", group: "가", status: "소신점수 이상", suneung: 643.14, naesin: 0.00, myScore: 643.14, myPct: 2.440, rank: 11379, cutProper: 649.44, cutExpected: 646.12, cutBold: 642.83, pctProper: 1.55, pctExpected: 2.01, pctBold: 2.55, quota: 24, pastPass: [2.44, 2.54, 2.55, 3.18, 3.82], past70: [2.08, 2.19, 2.49, 2.81, 3.14] },
  { id: "KU-영어영문학과[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "영어영문학과[교과]", group: "가", status: "소신점수 이상", suneung: 514.51, naesin: 196.00, myScore: 710.51, myPct: 2.440, rank: 11379, cutProper: 714.99, cutExpected: 711.47, cutBold: 706.82, pctProper: 1.64, pctExpected: 2.28, pctBold: 3.28, quota: 14, pastPass: [3.38, 2.50, 3.21, null, null], past70: [2.89, 2.37, 2.84, null, null] },
  { id: "KU-인공지능학과-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "인공지능학과", group: "가", status: "소신점수 이상", suneung: 643.02, naesin: 0.00, myScore: 643.02, myPct: 2.728, rank: 12719, cutProper: 656.16, cutExpected: 651.12, cutBold: 642.51, pctProper: 1.08, pctExpected: 1.58, pctBold: 2.86, quota: 26, pastPass: [1.70, 1.91, null, null, null], past70: [1.44, 1.62, null, null, null] },
  { id: "KU-인공지능학과[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "인공지능학과[교과]", group: "가", status: "소신점수 이상", suneung: 514.41, naesin: 196.00, myScore: 710.41, myPct: 2.728, rank: 12719, cutProper: 721.36, cutExpected: 715.82, cutBold: 708.56, pctProper: 1.04, pctExpected: 1.74, pctBold: 3.19, quota: 12, pastPass: [2.47, 2.52, null, null, null], past70: [2.06, 2.12, null, null, null] },
  { id: "KU-일어일문학과-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "일어일문학과", group: "가", status: "소신점수 이상", suneung: 643.14, naesin: 0.00, myScore: 643.14, myPct: 2.440, rank: 11379, cutProper: 648.61, cutExpected: 645.16, cutBold: 641.98, pctProper: 1.66, pctExpected: 2.15, pctBold: 2.70, quota: 10, pastPass: [2.39, 2.81, 2.82, 3.28, 4.29], past70: [2.32, 2.58, 2.74, 3.02, 3.63] },
  { id: "KU-일어일문학과[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "일어일문학과[교과]", group: "가", status: "소신점수 이상", suneung: 514.51, naesin: 196.00, myScore: 710.51, myPct: 2.440, rank: 11379, cutProper: 714.24, cutExpected: 710.86, cutBold: 707.68, pctProper: 1.76, pctExpected: 2.44, pctBold: 3.09, quota: 6, pastPass: [2.91, 2.95, 3.60, null, null], past70: [2.47, 2.95, 3.16, null, null] },
  { id: "KU-자유전공학부[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "자유전공학부[교과]", group: "가", status: "소신점수 이상", suneung: 514.51, naesin: 196.00, myScore: 710.51, myPct: 2.440, rank: 11379, cutProper: 718.41, cutExpected: 715.03, cutBold: 709.00, pctProper: 1.17, pctExpected: 1.63, pctBold: 2.80, quota: 14, pastPass: [2.12, 8.17, 1.78, null, null], past70: [1.78, 7.19, 1.59, null, null] },
  { id: "KU-전기전자공학부[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "전기전자공학부[교과]", group: "가", status: "소신점수 이상", suneung: 514.41, naesin: 196.00, myScore: 710.41, myPct: 2.728, rank: 12719, cutProper: 722.11, cutExpected: 716.87, cutBold: 708.29, pctProper: 0.96, pctExpected: 1.58, pctBold: 3.24, quota: 33, pastPass: [3.77, 2.63, 1.80, null, null], past70: [3.26, 2.25, 1.51, null, null] },
  { id: "KU-정치외교학과-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "정치외교학과", group: "가", status: "소신점수 이상", suneung: 643.14, naesin: 0.00, myScore: 643.14, myPct: 2.440, rank: 11379, cutProper: 649.80, cutExpected: 646.17, cutBold: 639.90, pctProper: 1.48, pctExpected: 1.99, pctBold: 3.03, quota: 17, pastPass: [2.49, 2.32, 2.25, 3.63, 4.03], past70: [1.60, 1.95, 2.08, 2.44, 2.41] },
  { id: "KU-정치외교학과[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "정치외교학과[교과]", group: "가", status: "소신점수 이상", suneung: 514.51, naesin: 196.00, myScore: 710.51, myPct: 2.440, rank: 11379, cutProper: 715.06, cutExpected: 711.58, cutBold: 708.88, pctProper: 1.62, pctExpected: 2.25, pctBold: 2.84, quota: 11, pastPass: [1.91, 2.87, 2.79, null, null], past70: [1.91, 2.51, 2.28, null, null] },
  { id: "KU-중어중문학과-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "중어중문학과", group: "가", status: "소신점수 이상", suneung: 643.14, naesin: 0.00, myScore: 643.14, myPct: 2.440, rank: 11379, cutProper: 648.35, cutExpected: 644.26, cutBold: 639.55, pctProper: 1.69, pctExpected: 2.28, pctBold: 3.10, quota: 12, pastPass: [2.49, 2.58, 3.04, 3.51, 5.22], past70: [2.35, 2.37, 2.90, 3.37, 3.82] },
  { id: "KU-지구환경과학과-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "지구환경과학과", group: "가", status: "소신점수 이상", suneung: 643.02, naesin: 0.00, myScore: 643.02, myPct: 2.728, rank: 12719, cutProper: 653.35, cutExpected: 647.89, cutBold: 642.67, pctProper: 1.36, pctExpected: 1.98, pctBold: 2.83, quota: 8, pastPass: [2.22, 4.20, 2.38, 2.49, 3.13], past70: [1.75, 2.43, 2.27, 2.30, 2.49] },
  { id: "KU-지구환경과학과[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "지구환경과학과[교과]", group: "가", status: "소신점수 이상", suneung: 514.41, naesin: 196.00, myScore: 710.41, myPct: 2.728, rank: 12719, cutProper: 719.12, cutExpected: 713.52, cutBold: 707.83, pctProper: 1.28, pctExpected: 2.14, pctBold: 3.29, quota: 5, pastPass: [2.62, 3.52, 3.10, null, null], past70: [2.17, 2.97, 2.62, null, null] },
  { id: "KU-지리교육과-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "지리교육과", group: "가", status: "소신점수 이상", suneung: 643.14, naesin: 0.00, myScore: 643.14, myPct: 2.440, rank: 11379, cutProper: 647.75, cutExpected: 644.37, cutBold: 641.17, pctProper: 1.77, pctExpected: 2.27, pctBold: 2.82, quota: 8, pastPass: [2.58, 2.83, 2.94, 3.34, 4.24], past70: [2.40, 2.58, 2.87, 3.11, 3.87] },
  { id: "KU-철학과-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "철학과", group: "가", status: "소신점수 이상", suneung: 643.14, naesin: 0.00, myScore: 643.14, myPct: 2.440, rank: 11379, cutProper: 648.82, cutExpected: 645.90, cutBold: 638.70, pctProper: 1.63, pctExpected: 2.10, pctBold: 3.24, quota: 9, pastPass: [1.94, 3.07, 2.71, 4.73, 3.50], past70: [1.70, 2.88, 2.54, 2.90, 3.04] },
  { id: "KU-철학과[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "철학과[교과]", group: "가", status: "소신점수 이상", suneung: 514.51, naesin: 196.00, myScore: 710.51, myPct: 2.440, rank: 11379, cutProper: 714.52, cutExpected: 711.02, cutBold: 704.91, pctProper: 1.71, pctExpected: 2.39, pctBold: 3.66, quota: 6, pastPass: [2.51, 6.40, 3.31, null, null], past70: [2.14, 5.55, 2.89, null, null] },
  { id: "KU-컴퓨터학과-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "컴퓨터학과", group: "가", status: "소신점수 이상", suneung: 643.02, naesin: 0.00, myScore: 643.02, myPct: 2.728, rank: 12719, cutProper: 658.70, cutExpected: 650.81, cutBold: 640.34, pctProper: 0.88, pctExpected: 1.61, pctBold: 3.24, quota: 24, pastPass: [1.78, 2.34, 2.33, 1.54, null], past70: [1.58, 1.66, 1.37, 1.18, null] },
  { id: "KU-컴퓨터학과[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "컴퓨터학과[교과]", group: "가", status: "소신점수 이상", suneung: 514.41, naesin: 196.00, myScore: 710.41, myPct: 2.728, rank: 12719, cutProper: 721.03, cutExpected: 715.67, cutBold: 709.23, pctProper: 1.07, pctExpected: 1.77, pctBold: 3.04, quota: 16, pastPass: [1.52, 2.95, 1.69, null, null], past70: [1.51, 2.50, 1.39, null, null] },
  { id: "KU-통계학과[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "통계학과[교과]", group: "가", status: "소신점수 이상", suneung: 514.51, naesin: 196.00, myScore: 710.51, myPct: 2.440, rank: 11379, cutProper: 717.39, cutExpected: 713.49, cutBold: 708.18, pctProper: 1.26, pctExpected: 1.89, pctBold: 2.99, quota: 11, pastPass: [1.91, 4.47, 1.90, null, null], past70: [1.60, 3.07, 1.73, null, null] },
  { id: "KU-학부대학-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "학부대학", group: "가", status: "소신점수 이상", suneung: 643.02, naesin: 0.00, myScore: 643.02, myPct: 2.728, rank: 12719, cutProper: 656.76, cutExpected: 649.58, cutBold: 641.06, pctProper: 1.03, pctExpected: 1.78, pctBold: 3.14, quota: 20, pastPass: [2.95, 1.55, null, null, null], past70: [1.99, 1.47, null, null, null] },
  { id: "KU-학부대학[교과]-수시이월", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "학부대학[교과]", group: "수시이월", status: "소신점수 이상", suneung: 514.41, naesin: 196.00, myScore: 710.41, myPct: 2.728, rank: 12719, cutProper: 720.62, cutExpected: 714.50, cutBold: 708.21, pctProper: 1.11, pctExpected: 1.96, pctBold: 3.25, quota: 0, pastPass: [null, 2.03, null, null, null], past70: [null, 1.69, null, null, null] },
  { id: "KU-한국사학과-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "한국사학과", group: "가", status: "소신점수 이상", suneung: 643.14, naesin: 0.00, myScore: 643.14, myPct: 2.440, rank: 11379, cutProper: 648.02, cutExpected: 644.27, cutBold: 639.02, pctProper: 1.73, pctExpected: 2.28, pctBold: 3.17, quota: 6, pastPass: [2.89, 3.07, 2.91, 3.47, 5.58], past70: [2.40, 2.42, 2.86, 3.30, 3.47] },
  { id: "KU-한문학과-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "한문학과", group: "가", status: "소신점수 이상", suneung: 643.14, naesin: 0.00, myScore: 643.14, myPct: 2.440, rank: 11379, cutProper: 647.67, cutExpected: 644.05, cutBold: 641.11, pctProper: 1.80, pctExpected: 2.32, pctBold: 2.84, quota: 6, pastPass: [2.58, 3.24, 3.05, 3.41, 4.14], past70: [2.21, 3.07, 3.00, 3.33, 4.01] },
  { id: "KU-행정학과-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "행정학과", group: "가", status: "소신점수 이상", suneung: 643.14, naesin: 0.00, myScore: 643.14, myPct: 2.440, rank: 11379, cutProper: 649.73, cutExpected: 646.24, cutBold: 641.83, pctProper: 1.50, pctExpected: 1.97, pctBold: 2.73, quota: 18, pastPass: [2.49, 3.31, 2.09, 2.92, 2.66], past70: [1.65, 2.31, 2.05, 2.26, 2.30] },
  { id: "KU-행정학과[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "행정학과[교과]", group: "가", status: "소신점수 이상", suneung: 514.51, naesin: 196.00, myScore: 710.51, myPct: 2.440, rank: 11379, cutProper: 715.17, cutExpected: 711.80, cutBold: 706.34, pctProper: 1.60, pctExpected: 2.22, pctBold: 3.35, quota: 10, pastPass: [5.35, 4.07, 2.76, null, null], past70: [3.96, 3.03, 2.25, null, null] },
  { id: "KU-화공생명공학과[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "화공생명공학과[교과]", group: "가", status: "소신점수 이상", suneung: 514.41, naesin: 196.00, myScore: 710.41, myPct: 2.728, rank: 12719, cutProper: 721.65, cutExpected: 716.22, cutBold: 709.47, pctProper: 1.00, pctExpected: 1.66, pctBold: 3.01, quota: 12, pastPass: [2.47, 2.66, 2.05, null, null], past70: [2.06, 2.28, 1.72, null, null] },
  { id: "KU-화학과[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "화학과[교과]", group: "가", status: "소신점수 이상", suneung: 514.41, naesin: 196.00, myScore: 710.41, myPct: 2.728, rank: 12719, cutProper: 720.45, cutExpected: 714.75, cutBold: 708.19, pctProper: 1.13, pctExpected: 1.93, pctBold: 3.25, quota: 6, pastPass: [2.06, 2.37, 2.44, null, null], past70: [1.90, 1.97, 2.04, null, null] },
  { id: "KU-환경생태공학부-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "환경생태공학부", group: "가", status: "소신점수 이상", suneung: 643.02, naesin: 0.00, myScore: 643.02, myPct: 2.728, rank: 12719, cutProper: 653.10, cutExpected: 647.62, cutBold: 642.02, pctProper: 1.39, pctExpected: 2.03, pctBold: 2.95, quota: 15, pastPass: [1.83, 2.17, 2.41, 2.71, 3.40], past70: [1.80, 2.03, 2.27, 2.43, 2.42] },
  { id: "KU-환경생태공학부[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "환경생태공학부[교과]", group: "가", status: "소신점수 이상", suneung: 514.41, naesin: 196.00, myScore: 710.41, myPct: 2.728, rank: 12719, cutProper: 718.99, cutExpected: 713.45, cutBold: 706.15, pctProper: 1.30, pctExpected: 2.16, pctBold: 3.76, quota: 10, pastPass: [2.41, 2.61, 2.89, null, null], past70: [2.34, 2.23, 2.45, null, null] },
  { id: "SGU-반도체공학과-나", univ: "서강대학교", shortUniv: "서강대", univType: "서강대", major: "반도체공학과", group: "나", status: "소신점수 이상", suneung: 496.83, naesin: 0.00, myScore: 496.83, myPct: 2.386, rank: 11128, cutProper: 501.01, cutExpected: 497.14, cutBold: 493.06, pctProper: 1.37, pctExpected: 2.31, pctBold: 3.56, quota: 14, pastPass: [2.02, null, null, null, null], past70: [1.17, null, null, null, null] },
  { id: "SGU-자유전공학부(인문학기반)-다", univ: "서강대학교", shortUniv: "서강대", univType: "서강대", major: "자유전공학부(인문학기반)", group: "다", status: "소신점수 이상", suneung: 496.83, naesin: 0.00, myScore: 496.83, myPct: 2.386, rank: 11128, cutProper: 499.96, cutExpected: 497.42, cutBold: 495.01, pctProper: 1.60, pctExpected: 2.28, pctBold: 2.96, quota: 49, pastPass: [2.39, 2.44, null, null, null], past70: [2.17, 2.31, null, null, null] },
  { id: "SGU-컴퓨터공학과-나", univ: "서강대학교", shortUniv: "서강대", univType: "서강대", major: "컴퓨터공학과", group: "나", status: "소신점수 이상", suneung: 496.83, naesin: 0.00, myScore: 496.83, myPct: 2.386, rank: 11128, cutProper: 499.94, cutExpected: 497.14, cutBold: 490.54, pctProper: 1.60, pctExpected: 2.31, pctBold: 4.43, quota: 32, pastPass: [2.45, 3.92, 2.45, 2.12, 3.31], past70: [2.14, 2.98, 2.04, 1.97, 2.30] },
  { id: "SGU-화공생명공학과-나", univ: "서강대학교", shortUniv: "서강대", univType: "서강대", major: "화공생명공학과", group: "나", status: "소신점수 이상", suneung: 496.83, naesin: 0.00, myScore: 496.83, myPct: 2.386, rank: 11128, cutProper: 499.99, cutExpected: 497.22, cutBold: 488.45, pctProper: 1.60, pctExpected: 2.29, pctBold: 5.24, quota: 33, pastPass: [2.39, 3.13, 5.79, 2.65, 2.80], past70: [2.03, 2.67, 3.79, 2.45, 2.51] },
  { id: "SKKU-자연과학계열-가", univ: "성균관대학교", shortUniv: "성균관대", univType: "성균관", major: "자연과학계열", group: "가", status: "소신점수 이상", suneung: 651.35, naesin: 0.00, myScore: 651.35, myPct: 2.949, rank: 13650, cutProper: 657.88, cutExpected: 653.42, cutBold: 646.62, pctProper: 1.78, pctExpected: 2.53, pctBold: 4.10, quota: 120, pastPass: [2.54, 3.09, 3.57, 3.61, 4.34], past70: [2.33, 2.69, 3.36, 3.41, 3.70] },
  { id: "SKKU-자유전공계열-가", univ: "성균관대학교", shortUniv: "성균관대", univType: "성균관", major: "자유전공계열", group: "가", status: "소신점수 이상", suneung: 647.77, naesin: 0.00, myScore: 647.77, myPct: 2.830, rank: 13194, cutProper: 659.54, cutExpected: 653.60, cutBold: 647.00, pctProper: 1.08, pctExpected: 1.77, pctBold: 3.02, quota: 110, pastPass: [2.19, 2.54, null, null, null], past70: [1.99, 2.06, null, null, null] },
  { id: "SKKU-전자전기정보공학부-나", univ: "성균관대학교", shortUniv: "성균관대", univType: "성균관", major: "전자전기정보공학부", group: "나", status: "소신점수 이상", suneung: 962.75, naesin: 0.00, myScore: 962.75, myPct: 2.094, rank: 9763, cutProper: 970.99, cutExpected: 963.60, cutBold: 953.36, pctProper: 1.42, pctExpected: 2.05, pctBold: 3.03, quota: 66, pastPass: [2.06, 3.59, 2.16, 2.65, 2.99], past70: [1.56, 2.74, 1.96, 2.51, 2.83] },
  { id: "SKKU-컴퓨터공학과-나", univ: "성균관대학교", shortUniv: "성균관대", univType: "성균관", major: "컴퓨터공학과", group: "나", status: "소신점수 이상", suneung: 958.75, naesin: 0.00, myScore: 958.75, myPct: 2.299, rank: 10718, cutProper: 969.60, cutExpected: 961.77, cutBold: 953.40, pctProper: 1.40, pctExpected: 1.98, pctBold: 2.77, quota: 21, pastPass: [null, null, null, null, null], past70: [null, null, null, null, null] },
  { id: "CAU-산업보안학과(계약)/자연-나", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "산업보안학과(계약)/자연", group: "나", status: "소신점수 이상", suneung: 679.13, naesin: 100.00, myScore: 779.13, myPct: 2.867, rank: 13366, cutProper: 791.83, cutExpected: 784.91, cutBold: 776.31, pctProper: 1.09, pctExpected: 1.88, pctBold: 3.43, quota: 7, pastPass: [null, null, null, null, null], past70: [null, null, null, null, null] },
  { id: "CAU-전자전기공학부-수시이월", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "전자전기공학부", group: "수시이월", status: "소신점수 이상", suneung: 679.13, naesin: 100.00, myScore: 779.13, myPct: 2.867, rank: 13366, cutProper: 786.52, cutExpected: 781.67, cutBold: 776.94, pctProper: 1.66, pctExpected: 2.37, pctBold: 3.32, quota: 0, pastPass: [null, null, 3.19, 3.54, null], past70: [null, null, 3.13, 3.41, null] },
  { id: "CAU-지능형반도체공학과-나", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "지능형반도체공학과", group: "나", status: "소신점수 이상", suneung: 679.13, naesin: 100.00, myScore: 779.13, myPct: 2.867, rank: 13366, cutProper: 786.52, cutExpected: 781.67, cutBold: 774.85, pctProper: 1.66, pctExpected: 2.37, pctBold: 3.75, quota: 12, pastPass: [2.13, null, null, null, null], past70: [2.01, null, null, null, null] },
  { id: "HYU-건축공학부-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "건축공학부", group: "가", status: "소신점수 이상", suneung: 840.98, naesin: 0.00, myScore: 840.98, myPct: 2.718, rank: 12673, cutProper: 848.49, cutExpected: 842.16, cutBold: 836.81, pctProper: 1.76, pctExpected: 2.61, pctBold: 3.43, quota: 17, pastPass: [3.30, 2.95, 3.46, 3.80, 3.75], past70: [3.03, 2.84, 3.18, 3.16, 3.02] },
  { id: "HYU-건축학부-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "건축학부", group: "가", status: "소신점수 이상", suneung: 840.98, naesin: 0.00, myScore: 840.98, myPct: 2.718, rank: 12673, cutProper: 847.85, cutExpected: 841.14, cutBold: 836.18, pctProper: 1.80, pctExpected: 2.71, pctBold: 3.54, quota: 18, pastPass: [3.30, 4.69, 3.52, 3.53, 3.34], past70: [3.08, 2.88, 3.45, 3.30, 2.10] },
  { id: "HYU-기계공학부-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "기계공학부", group: "가", status: "소신점수 이상", suneung: 840.98, naesin: 0.00, myScore: 840.98, myPct: 2.718, rank: 12673, cutProper: 850.92, cutExpected: 844.93, cutBold: 838.53, pctProper: 1.52, pctExpected: 2.21, pctBold: 3.13, quota: 66, pastPass: [2.71, 3.77, 2.78, 2.92, 2.59], past70: [2.33, 2.32, 2.62, 2.65, 2.45] },
  { id: "HYU-데이터사이언스학부-나", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "데이터사이언스학부", group: "나", status: "소신점수 이상", suneung: 840.98, naesin: 0.00, myScore: 840.98, myPct: 2.718, rank: 12673, cutProper: 852.57, cutExpected: 845.59, cutBold: 838.26, pctProper: 1.36, pctExpected: 2.11, pctBold: 3.18, quota: 34, pastPass: [3.09, 2.86, 2.08, 2.93, 3.96], past70: [2.47, 2.31, 1.81, 2.43, 2.23] },
  { id: "HYU-도시공학과-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "도시공학과", group: "가", status: "소신점수 이상", suneung: 840.98, naesin: 0.00, myScore: 840.98, myPct: 2.718, rank: 12673, cutProper: 847.80, cutExpected: 841.07, cutBold: 836.51, pctProper: 1.80, pctExpected: 2.72, pctBold: 3.48, quota: 16, pastPass: [3.00, 4.16, 3.31, 3.43, 4.03], past70: [2.93, 3.42, 3.26, 3.26, 3.97] },
  { id: "HYU-물리학과-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "물리학과", group: "가", status: "소신점수 이상", suneung: 840.98, naesin: 0.00, myScore: 840.98, myPct: 2.718, rank: 12673, cutProper: 848.51, cutExpected: 842.20, cutBold: 832.12, pctProper: 1.76, pctExpected: 2.60, pctBold: 4.34, quota: 15, pastPass: [3.18, 6.92, 3.40, 3.07, 3.58], past70: [2.81, 2.67, 3.15, 2.99, 2.99] },
  { id: "HYU-미래자동차공학과-나", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "미래자동차공학과", group: "나", status: "소신점수 이상", suneung: 840.98, naesin: 0.00, myScore: 840.98, myPct: 2.718, rank: 12673, cutProper: 851.90, cutExpected: 846.01, cutBold: 838.30, pctProper: 1.41, pctExpected: 2.05, pctBold: 3.18, quota: 30, pastPass: [2.80, 3.16, 1.82, 2.43, 3.50], past70: [2.23, 2.65, 1.66, 2.07, 2.21] },
  { id: "HYU-산업공학과-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "산업공학과", group: "가", status: "소신점수 이상", suneung: 840.98, naesin: 0.00, myScore: 840.98, myPct: 2.718, rank: 12673, cutProper: 850.75, cutExpected: 844.77, cutBold: 836.72, pctProper: 1.54, pctExpected: 2.23, pctBold: 3.45, quota: 20, pastPass: [4.60, 3.67, 2.68, 2.82, 3.31], past70: [4.11, 2.31, 2.62, 2.69, 2.45] },
  { id: "HYU-생명공학과-나", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "생명공학과", group: "나", status: "소신점수 이상", suneung: 840.98, naesin: 0.00, myScore: 840.98, myPct: 2.718, rank: 12673, cutProper: 851.26, cutExpected: 845.59, cutBold: 836.46, pctProper: 1.47, pctExpected: 2.11, pctBold: 3.50, quota: 11, pastPass: [2.64, 2.86, 2.24, 2.98, 4.57], past70: [2.18, 2.65, 2.18, 2.51, 2.09] },
  { id: "HYU-생명과학과-나", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "생명과학과", group: "나", status: "소신점수 이상", suneung: 840.98, naesin: 0.00, myScore: 840.98, myPct: 2.718, rank: 12673, cutProper: 850.83, cutExpected: 844.85, cutBold: 837.73, pctProper: 1.53, pctExpected: 2.22, pctBold: 3.28, quota: 17, pastPass: [2.57, 3.10, 2.62, 4.98, 3.14], past70: [2.38, 2.76, 2.54, 3.16, 2.88] },
  { id: "HYU-수학과-나", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "수학과", group: "나", status: "소신점수 이상", suneung: 840.98, naesin: 0.00, myScore: 840.98, myPct: 2.718, rank: 12673, cutProper: 851.49, cutExpected: 845.67, cutBold: 839.29, pctProper: 1.45, pctExpected: 2.10, pctBold: 2.99, quota: 15, pastPass: [3.33, 3.28, 2.73, 3.03, 2.70], past70: [2.42, 2.78, 2.55, 2.70, 1.83] },
  { id: "HYU-신소재공학부-나", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "신소재공학부", group: "나", status: "소신점수 이상", suneung: 840.98, naesin: 0.00, myScore: 840.98, myPct: 2.718, rank: 12673, cutProper: 852.85, cutExpected: 847.04, cutBold: 840.84, pctProper: 1.33, pctExpected: 1.91, pctBold: 2.77, quota: 41, pastPass: [2.86, 2.95, 2.17, 2.68, 3.01], past70: [2.44, 2.40, 2.06, 2.43, 2.64] },
  { id: "HYU-에너지공학과-나", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "에너지공학과", group: "나", status: "소신점수 이상", suneung: 840.98, naesin: 0.00, myScore: 840.98, myPct: 2.718, rank: 12673, cutProper: 850.64, cutExpected: 844.63, cutBold: 837.96, pctProper: 1.55, pctExpected: 2.26, pctBold: 3.25, quota: 14, pastPass: [2.41, 3.10, 3.77, 2.58, 3.51], past70: [2.08, 2.37, 1.93, 2.14, 1.42] },
  { id: "HYU-원자력공학과-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "원자력공학과", group: "가", status: "소신점수 이상", suneung: 840.98, naesin: 0.00, myScore: 840.98, myPct: 2.718, rank: 12673, cutProper: 850.83, cutExpected: 844.85, cutBold: 839.11, pctProper: 1.53, pctExpected: 2.22, pctBold: 3.03, quota: 17, pastPass: [2.63, 3.55, 3.06, 3.00, 2.99], past70: [2.45, 2.46, 2.94, 2.91, 2.99] },
  { id: "HYU-유기나노공학과-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "유기나노공학과", group: "가", status: "소신점수 이상", suneung: 840.98, naesin: 0.00, myScore: 840.98, myPct: 2.718, rank: 12673, cutProper: 850.56, cutExpected: 844.56, cutBold: 838.09, pctProper: 1.57, pctExpected: 2.26, pctBold: 3.22, quota: 14, pastPass: [3.18, 4.26, 2.79, 2.93, 2.88], past70: [3.12, 2.89, 2.61, 2.68, 2.55] },
  { id: "HYU-자원환경공학과-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "자원환경공학과", group: "가", status: "소신점수 이상", suneung: 840.98, naesin: 0.00, myScore: 840.98, myPct: 2.718, rank: 12673, cutProper: 848.50, cutExpected: 842.19, cutBold: 834.87, pctProper: 1.76, pctExpected: 2.61, pctBold: 3.81, quota: 13, pastPass: [3.13, 5.62, 3.21, 3.38, 3.54], past70: [2.96, 3.10, 3.18, 3.22, 3.49] },
  { id: "HYU-전기생체공학부(바이오메디컬공학)-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "전기생체공학부(바이오메디컬공학)", group: "가", status: "소신점수 이상", suneung: 840.98, naesin: 0.00, myScore: 840.98, myPct: 2.718, rank: 12673, cutProper: 851.65, cutExpected: 845.75, cutBold: 832.68, pctProper: 1.44, pctExpected: 2.09, pctBold: 4.25, quota: 12, pastPass: [4.07, 6.05, 2.68, 2.83, 2.68], past70: [3.58, 2.53, 2.50, 2.58, 2.56] },
  { id: "HYU-전기생체공학부(전기공학)-나", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "전기생체공학부(전기공학)", group: "나", status: "소신점수 이상", suneung: 840.98, naesin: 0.00, myScore: 840.98, myPct: 2.718, rank: 12673, cutProper: 850.91, cutExpected: 844.92, cutBold: 835.95, pctProper: 1.52, pctExpected: 2.21, pctBold: 3.61, quota: 27, pastPass: [2.57, 4.32, 2.50, 3.15, 4.77], past70: [2.40, 2.91, 2.42, 2.40, 2.19] },
  { id: "HYU-정보시스템학과-나", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "정보시스템학과", group: "나", status: "소신점수 이상", suneung: 844.67, naesin: 0.00, myScore: 844.67, myPct: 2.448, rank: 11413, cutProper: 850.24, cutExpected: 846.01, cutBold: 839.08, pctProper: 1.63, pctExpected: 2.22, pctBold: 3.22, quota: 18, pastPass: [2.69, 2.56, 2.79, 8.32, 2.61], past70: [2.48, 2.14, 2.37, 2.57, 2.56] },
  { id: "HYU-컴퓨터소프트웨어학부-나", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "컴퓨터소프트웨어학부", group: "나", status: "소신점수 이상", suneung: 840.98, naesin: 0.00, myScore: 840.98, myPct: 2.718, rank: 12673, cutProper: 855.04, cutExpected: 848.73, cutBold: 837.96, pctProper: 1.17, pctExpected: 1.72, pctBold: 3.25, quota: 66, pastPass: [2.64, 5.06, 2.20, 2.25, 1.98], past70: [2.30, 2.43, 2.10, 2.07, 1.54] },
  { id: "HYU-화학공학과-나", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "화학공학과", group: "나", status: "소신점수 이상", suneung: 840.98, naesin: 0.00, myScore: 840.98, myPct: 2.718, rank: 12673, cutProper: 850.62, cutExpected: 844.60, cutBold: 838.53, pctProper: 1.55, pctExpected: 2.26, pctBold: 3.13, quota: 24, pastPass: [2.86, 3.16, 3.15, 3.15, 2.88], past70: [2.23, 2.37, 2.10, 2.54, 2.29] },
  { id: "HYU-화학과-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "화학과", group: "가", status: "소신점수 이상", suneung: 840.98, naesin: 0.00, myScore: 840.98, myPct: 2.718, rank: 12673, cutProper: 848.50, cutExpected: 842.19, cutBold: 836.82, pctProper: 1.76, pctExpected: 2.61, pctBold: 3.43, quota: 19, pastPass: [3.18, 4.16, 3.21, 3.27, 3.31], past70: [2.78, 3.43, 3.11, 3.08, 2.67] },
];

// 분석 대상에서 빠진 모집단위 (소신점수 미만 · 결격 제외) — 화면의 '제외 학과 참고' 목록용
const RAW_EXCLUDED_RECORDS = [
  { id: "KU-의과대학-가", univ: "고려대학교", shortUniv: "고려대", univType: "★의대", major: "의과대학", group: "가", status: "소신점수 미만", myScore: 643.02, myPct: 2.728, cutProper: 685.73, cutExpected: 683.22, cutBold: 681.42, pctBold: 0.08, quota: 20 },
  { id: "KU-의과대학[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "★의대", major: "의과대학[교과]", group: "가", status: "소신점수 미만", myScore: 710.41, myPct: 2.728, cutProper: 744.52, cutExpected: 742.36, cutBold: 740.22, pctBold: 0.10, quota: 19 },
  { id: "SKKU-의예과-가", univ: "성균관대학교", shortUniv: "성균관대", univType: "★의대", major: "의예과", group: "가", status: "소신점수 미만", myScore: 651.55, myPct: 2.586, cutProper: 685.94, cutExpected: 684.50, cutBold: 683.00, pctBold: 0.07, quota: 16 },
  { id: "EWHA-의예과/인문-나", univ: "이화여자대학교", shortUniv: "이화여대", univType: "★의대", major: "의예과/인문", group: "나", status: "소신점수 미만", myScore: 950.22, myPct: 2.545, cutProper: 985.46, cutExpected: 981.80, cutBold: 977.01, pctBold: 0.33, quota: 8 },
  { id: "EWHA-의예과/자연-나", univ: "이화여자대학교", shortUniv: "이화여대", univType: "★의대", major: "의예과/자연", group: "나", status: "소신점수 미만", myScore: 950.85, myPct: 3.032, cutProper: 999.08, cutExpected: 995.90, cutBold: 992.03, pctBold: 0.24, quota: 45 },
  { id: "CAU-의학부-나", univ: "중앙대학교", shortUniv: "중앙대", univType: "★의대", major: "의학부", group: "나", status: "소신점수 미만", myScore: 779.13, myPct: 2.867, cutProper: 818.24, cutExpected: 815.90, cutBold: 812.92, pctBold: 0.14, quota: 42 },
  { id: "HYU-의예과-나", univ: "한양대학교", shortUniv: "한양대", univType: "★의대", major: "의예과", group: "나", status: "소신점수 미만", myScore: 840.98, myPct: 2.718, cutProper: 889.52, cutExpected: 886.90, cutBold: 884.29, pctBold: 0.11, quota: 44 },
  { id: "SKKU-약학과-가", univ: "성균관대학교", shortUniv: "성균관대", univType: "★약대", major: "약학과", group: "가", status: "소신점수 미만", myScore: 651.35, myPct: 2.949, cutProper: 676.60, cutExpected: 672.84, cutBold: 669.18, pctBold: 0.64, quota: 30 },
  { id: "EWHA-약학부(미래산업약학)-가", univ: "이화여자대학교", shortUniv: "이화여대", univType: "★약대", major: "약학부(미래산업약학)", group: "가", status: "소신점수 미만", myScore: 950.85, myPct: 2.589, cutProper: 971.98, cutExpected: 966.09, cutBold: 961.37, pctBold: 1.27, quota: 20 },
  { id: "EWHA-약학부(약학)-가", univ: "이화여자대학교", shortUniv: "이화여대", univType: "★약대", major: "약학부(약학)", group: "가", status: "소신점수 미만", myScore: 950.85, myPct: 3.032, cutProper: 983.90, cutExpected: 978.12, cutBold: 973.32, pctBold: 0.86, quota: 65 },
  { id: "CAU-약학부-가", univ: "중앙대학교", shortUniv: "중앙대", univType: "★약대", major: "약학부", group: "가", status: "소신점수 미만", myScore: 779.13, myPct: 2.867, cutProper: 805.02, cutExpected: 800.47, cutBold: 796.38, pctBold: 0.73, quota: 48 },
  { id: "KU-건축사회환경공학부-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "건축사회환경공학부", group: "가", status: "소신점수 미만", myScore: 643.02, myPct: 2.728, cutProper: 655.30, cutExpected: 650.02, cutBold: 645.55, pctBold: 2.38, quota: 19 },
  { id: "KU-건축학과-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "건축학과", group: "가", status: "소신점수 미만", myScore: 643.02, myPct: 2.728, cutProper: 653.85, cutExpected: 648.45, cutBold: 644.07, pctBold: 2.60, quota: 9 },
  { id: "KU-경영대학-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "경영대학", group: "가", status: "소신점수 미만", myScore: 643.14, myPct: 2.440, cutProper: 653.80, cutExpected: 648.42, cutBold: 643.34, pctBold: 2.47, quota: 73 },
  { id: "KU-공과대학[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "공과대학[교과]", group: "가", status: "소신점수 미만", myScore: 710.41, myPct: 2.728, cutProper: 721.15, cutExpected: 715.60, cutBold: 710.46, pctBold: 2.77, quota: 32 },
  { id: "KU-국어교육과-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "국어교육과", group: "가", status: "소신점수 미만", myScore: 643.14, myPct: 2.440, cutProper: 649.80, cutExpected: 646.52, cutBold: 643.40, pctBold: 2.46, quota: 10 },
  { id: "KU-기계공학부-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "기계공학부", group: "가", status: "소신점수 미만", myScore: 643.02, myPct: 2.728, cutProper: 656.78, cutExpected: 651.98, cutBold: 644.44, pctBold: 2.52, quota: 27 },
  { id: "KU-데이터과학과-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "데이터과학과", group: "가", status: "소신점수 미만", myScore: 643.02, myPct: 2.728, cutProper: 656.29, cutExpected: 651.66, cutBold: 646.20, pctBold: 2.24, quota: 9 },
  { id: "KU-물리학과-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "물리학과", group: "가", status: "소신점수 미만", myScore: 643.02, myPct: 2.728, cutProper: 655.39, cutExpected: 650.22, cutBold: 645.66, pctBold: 2.36, quota: 11 },
  { id: "KU-미디어학부-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "미디어학부", group: "가", status: "소신점수 미만", myScore: 643.14, myPct: 2.440, cutProper: 649.81, cutExpected: 646.61, cutBold: 643.28, pctBold: 2.48, quota: 12 },
  { id: "KU-반도체공학과-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "반도체공학과", group: "가", status: "소신점수 미만", myScore: 643.02, myPct: 2.728, cutProper: 662.13, cutExpected: 656.96, cutBold: 650.33, pctBold: 1.66, quota: 12 },
  { id: "KU-보건환경융합과학부-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "보건환경융합과학부", group: "가", status: "소신점수 미만", myScore: 643.02, myPct: 2.728, cutProper: 654.27, cutExpected: 649.29, cutBold: 644.43, pctBold: 2.53, quota: 26 },
  { id: "KU-생명과학부-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "생명과학부", group: "가", status: "소신점수 미만", myScore: 643.02, myPct: 2.728, cutProper: 656.19, cutExpected: 651.18, cutBold: 646.76, pctBold: 2.17, quota: 21 },
  { id: "KU-수학과-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "수학과", group: "가", status: "소신점수 미만", myScore: 643.02, myPct: 2.728, cutProper: 655.75, cutExpected: 650.77, cutBold: 643.59, pctBold: 2.69, quota: 11 },
  { id: "KU-수학과[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "수학과[교과]", group: "가", status: "소신점수 미만", myScore: 710.41, myPct: 2.728, cutProper: 721.00, cutExpected: 715.65, cutBold: 710.45, pctBold: 2.77, quota: 7 },
  { id: "KU-스마트모빌리티학부-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "스마트모빌리티학부", group: "가", status: "소신점수 미만", myScore: 643.02, myPct: 2.728, cutProper: 661.44, cutExpected: 653.69, cutBold: 647.05, pctBold: 2.12, quota: 20 },
  { id: "KU-식품공학과-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "식품공학과", group: "가", status: "소신점수 미만", myScore: 643.02, myPct: 2.728, cutProper: 654.71, cutExpected: 649.72, cutBold: 644.94, pctBold: 2.45, quota: 10 },
  { id: "KU-식품자원경제학과-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "식품자원경제학과", group: "가", status: "소신점수 미만", myScore: 643.14, myPct: 2.440, cutProper: 651.38, cutExpected: 648.29, cutBold: 643.27, pctBold: 2.48, quota: 12 },
  { id: "KU-신소재공학부-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "신소재공학부", group: "가", status: "소신점수 미만", myScore: 643.02, myPct: 2.728, cutProper: 657.08, cutExpected: 652.55, cutBold: 647.04, pctBold: 2.12, quota: 22 },
  { id: "KU-신소재공학부[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "신소재공학부[교과]", group: "가", status: "소신점수 미만", myScore: 710.41, myPct: 2.728, cutProper: 722.09, cutExpected: 716.86, cutBold: 711.50, pctBold: 2.54, quota: 20 },
  { id: "KU-융합에너지공학과-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "융합에너지공학과", group: "가", status: "소신점수 미만", myScore: 643.02, myPct: 2.728, cutProper: 657.02, cutExpected: 652.42, cutBold: 647.34, pctBold: 2.07, quota: 7 },
  { id: "KU-융합에너지공학과[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "융합에너지공학과[교과]", group: "가", status: "소신점수 미만", myScore: 710.41, myPct: 2.728, cutProper: 722.45, cutExpected: 716.67, cutBold: 710.89, pctBold: 2.69, quota: 4 },
  { id: "KU-자유전공학부-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "자유전공학부", group: "가", status: "소신점수 미만", myScore: 643.14, myPct: 2.440, cutProper: 653.86, cutExpected: 650.25, cutBold: 645.20, pctBold: 2.15, quota: 21 },
  { id: "KU-전기전자공학부-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "전기전자공학부", group: "가", status: "소신점수 미만", myScore: 643.02, myPct: 2.728, cutProper: 657.09, cutExpected: 652.56, cutBold: 646.93, pctBold: 2.14, quota: 41 },
  { id: "KU-차세대통신학과-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "차세대통신학과", group: "가", status: "소신점수 미만", myScore: 643.02, myPct: 2.728, cutProper: 657.29, cutExpected: 651.92, cutBold: 646.95, pctBold: 2.14, quota: 10 },
  { id: "KU-통계학과-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "통계학과", group: "가", status: "소신점수 미만", myScore: 643.14, myPct: 2.440, cutProper: 652.96, cutExpected: 648.82, cutBold: 644.42, pctBold: 2.25, quota: 19 },
  { id: "KU-화공생명공학과-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "화공생명공학과", group: "가", status: "소신점수 미만", myScore: 643.02, myPct: 2.728, cutProper: 656.59, cutExpected: 651.89, cutBold: 644.39, pctBold: 2.53, quota: 17 },
  { id: "KU-화학과-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "화학과", group: "가", status: "소신점수 미만", myScore: 643.02, myPct: 2.728, cutProper: 655.06, cutExpected: 649.87, cutBold: 644.98, pctBold: 2.45, quota: 10 },
  { id: "SGU-시스템반도체공학과-나", univ: "서강대학교", shortUniv: "서강대", univType: "서강대", major: "시스템반도체공학과", group: "나", status: "소신점수 미만", myScore: 496.83, myPct: 2.386, cutProper: 509.20, cutExpected: 506.09, cutBold: 502.94, pctBold: 1.05, quota: 10 },
  { id: "SKKU-건설환경공학부-다", univ: "성균관대학교", shortUniv: "성균관대", univType: "성균관", major: "건설환경공학부", group: "다", status: "소신점수 미만", myScore: 648.49, myPct: 3.056, cutProper: 658.74, cutExpected: 654.86, cutBold: 650.92, pctBold: 2.49, quota: 20 },
  { id: "SKKU-글로벌AI융합학부-가", univ: "성균관대학교", shortUniv: "성균관대", univType: "성균관", major: "글로벌AI융합학부", group: "가", status: "소신점수 미만", myScore: 651.35, myPct: 2.949, cutProper: 661.94, cutExpected: 656.85, cutBold: 651.53, pctBold: 2.93, quota: 10 },
  { id: "SKKU-글로벌바이오메디컬공학과-다", univ: "성균관대학교", shortUniv: "성균관대", univType: "성균관", major: "글로벌바이오메디컬공학과", group: "다", status: "소신점수 미만", myScore: 651.10, myPct: 3.083, cutProper: 665.79, cutExpected: 661.85, cutBold: 658.16, pctBold: 1.74, quota: 11 },
  { id: "SKKU-반도체시스템공학과-가", univ: "성균관대학교", shortUniv: "성균관대", univType: "성균관", major: "반도체시스템공학과", group: "가", status: "소신점수 미만", myScore: 651.35, myPct: 2.949, cutProper: 671.10, cutExpected: 667.76, cutBold: 661.30, pctBold: 1.32, quota: 15 },
  { id: "SKKU-반도체융합공학과-다", univ: "성균관대학교", shortUniv: "성균관대", univType: "성균관", major: "반도체융합공학과", group: "다", status: "소신점수 미만", myScore: 648.49, myPct: 3.056, cutProper: 667.44, cutExpected: 663.55, cutBold: 658.51, pctBold: 1.35, quota: 30 },
  { id: "SKKU-배터리학과-다", univ: "성균관대학교", shortUniv: "성균관대", univType: "성균관", major: "배터리학과", group: "다", status: "소신점수 미만", myScore: 651.10, myPct: 3.083, cutProper: 673.98, cutExpected: 669.20, cutBold: 665.57, pctBold: 0.92, quota: 10 },
  { id: "SKKU-양자정보공학과-다", univ: "성균관대학교", shortUniv: "성균관대", univType: "성균관", major: "양자정보공학과", group: "다", status: "소신점수 미만", myScore: 651.10, myPct: 3.083, cutProper: 670.63, cutExpected: 666.35, cutBold: 662.04, pctBold: 1.25, quota: 10 },
  { id: "SKKU-에너지학과-다", univ: "성균관대학교", shortUniv: "성균관대", univType: "성균관", major: "에너지학과", group: "다", status: "소신점수 미만", myScore: 651.10, myPct: 3.083, cutProper: 670.54, cutExpected: 666.28, cutBold: 660.88, pctBold: 1.44, quota: 10 },
  { id: "SKKU-인공지능학과-다", univ: "성균관대학교", shortUniv: "성균관대", univType: "성균관", major: "인공지능학과", group: "다", status: "소신점수 미만", myScore: 648.49, myPct: 3.056, cutProper: 661.91, cutExpected: 658.59, cutBold: 655.19, pctBold: 1.75, quota: 10 },
  { id: "SKKU-지능형소프트웨어학과-나", univ: "성균관대학교", shortUniv: "성균관대", univType: "성균관", major: "지능형소프트웨어학과", group: "나", status: "소신점수 미만", myScore: 962.75, myPct: 2.094, cutProper: 985.38, cutExpected: 979.12, cutBold: 972.44, pctBold: 1.28, quota: 15 },
  { id: "HYU-반도체공학과-나", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "반도체공학과", group: "나", status: "소신점수 미만", myScore: 840.98, myPct: 2.718, cutProper: 866.15, cutExpected: 860.00, cutBold: 855.45, pctBold: 1.14, quota: 8 },
  { id: "HYU-융합전자공학부-나", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "융합전자공학부", group: "나", status: "소신점수 미만", myScore: 840.98, myPct: 2.718, cutProper: 855.51, cutExpected: 849.96, cutBold: 841.34, pctBold: 2.69, quota: 80 },
];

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

const DEFAULT_UNIVERSITY_ORDER = ["고려대", "서강대", "성균관대", "한양대", "중앙대", "이화여대"];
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

// 추천 원서접수 포트폴리오 프리셋 (안정적 ID 직접 참조) · [교과] 전형 학과는 넣지 않음
const PRESET_PLANS = [
  {
    id: "plan-a",
    code: "플랜 A",
    title: "대학 간판 극대화형 (고려대 소신 도전)",
    subtitle: "나·다군 적정 구간 확보 후 가군 고려대 불어불문학과(일반) 소신 공략",
    slotIds: {
      "가": "KU-불어불문학과-가",
      "나": "SKKU-경영학과-나",
      "다": "EWHA-인공지능데이터사이언스학부/인문-다"
    }
  },
  {
    id: "plan-b",
    code: "플랜 B",
    title: "인문·상경·AI 균형형 (대형 정원 중심)",
    subtitle: "성균관대 대형 모집단위 + 다군 이화여대 AI/인문 적정 조합",
    slotIds: {
      "가": "SKKU-사회과학계열-가",
      "나": "SKKU-인문과학계열-나",
      "다": "EWHA-인공지능데이터사이언스학부/인문-다"
    }
  },
  {
    id: "plan-c",
    code: "플랜 C",
    title: "자연·공학·첨단학과 집중형",
    subtitle: "나군 이화여대 자연 통합선발 적정 + 가·다군 공학/AI 공략",
    slotIds: {
      "가": "CAU-기계공학부-가",
      "나": "EWHA-통합선발/자연-나",
      "다": "EWHA-인공지능데이터사이언스학부/자연-다"
    }
  }
];

// 프리셋 ID 참조 무결성 검사
PRESET_PLANS.forEach((plan) => {
  ["가", "나", "다"].forEach((g) => {
    const id = plan.slotIds[g];
    if (id && !ADMISSION_BY_ID.has(id)) {
      console.warn(`[PRESET_VALIDATION] ${plan.id}(${g}군)의 ID '${id}'를 ADMISSION_DATA에서 찾을 수 없습니다.`);
    } else if (id && ADMISSION_BY_ID.get(id).isGyogwa) {
      console.warn(`[PRESET_VALIDATION] ${plan.id}(${g}군)에 [교과] 전형 학과 '${id}'가 들어 있습니다. 플랜에는 교과 전형을 넣지 않습니다.`);
    }
  });
});

// (UNIVERSITY_ORDER는 상단에서 동적 관리)

// =========================================================================
// 2026 수능 후 정시 일정 기본 데이터
// =========================================================================
const SCHEDULE_MILESTONES = [
  { label: "수능성적 발표", date: "2026-12-11", tone: "announce" },
  { label: "정시 접수 시작", date: "2027-01-04", tone: "study" },
  { label: "첫 접수 마감 (고려·이화)", date: "2027-01-06", tone: "register" },
  { label: "접수 마감 (서강·성균관·한양·중앙)", date: "2027-01-07", tone: "register" },
  { label: "정시 발표 마감", date: "2027-02-05", tone: "announce" },
  { label: "정시 등록 시작", date: "2027-02-10", tone: "register" }
];

const SCHEDULE_DEFAULT_EVENTS = [
  // 2026년 11월
  { id: "ev-1119", date: "2026-11-19", title: "수능 (대학수학능력시험)", time: "08:40~17:45", category: "suneung", desc: "2027학년도 대학수학능력시험 응시일" },

  // 2026년 12월
  { id: "ev-1211", date: "2026-12-11", title: "수능성적 발표", time: "09:00", category: "announce", desc: "수능 성적통지표 발표 및 배부 (1일차)" },
  { id: "ev-1212", date: "2026-12-12", title: "수능성적 발표", time: "종일", category: "announce", desc: "수능 성적 확인 및 정시 환산점수 최종 점검 (2일차)" },

  // 2027년 1월
  // 원서접수는 대교협 기본일정(1.4~1.7 중 3일 이상) 안에서 대학마다 마감이 다릅니다.
  // 출처: https://www.kcue.or.kr/_upload/news/2025/04/30/application_25d9ccd90388d6ba316a2c7d398ff944.pdf
  //       고려대 정시모집요강 https://oku.korea.ac.kr/attach/202609/1790733929908_0.pdf
  //       대학별 마감시각 https://www.veritas-a.com/news/articleView.html?idxno=644239
  { id: "ev-apply-0104", date: "2027-01-04", title: "정시 접수", time: "시작일", category: "register", desc: "정시 모집 원서접수 시작 (시작 시각은 대학별 요강 확인)" },
  { id: "ev-apply-0105", date: "2027-01-05", title: "정시 접수", time: "종일", category: "register", desc: "정시 모집 원서접수 (2일차)" },
  { id: "ev-apply-0106", date: "2027-01-06", title: "정시 접수 마감 (고려·이화)", time: "이화 17:00 · 고려 18:00", category: "register", desc: "이화여대 17:00, 고려대 18:00 원서접수 마감" },
  { id: "ev-apply-0107", date: "2027-01-07", title: "정시 접수 마감 (서강·성균관·한양·중앙)", time: "18:00", category: "register", desc: "서강대·성균관대·한양대·중앙대 18:00 원서접수 마감. 대교협 기본일정상 마지막 날" },

  // 2027년 2월 (대교협 2027학년도 정시모집 기본일정)
  { id: "ev-0205", date: "2027-02-05", title: "정시 최초 합격자 발표 마감", time: "~마감", category: "announce", desc: "정시모집 최초 합격자 발표 마감일 (대학별 발표일 상이 · 입학처 공지 확인)" },
  { id: "ev-0210", date: "2027-02-10", title: "정시 최초 합격자 등록", time: "시작일", category: "register", desc: "정시모집 최초 합격자 등록 기간 (1일차)" },
  { id: "ev-0211", date: "2027-02-11", title: "정시 최초 합격자 등록", time: "종일", category: "register", desc: "정시모집 최초 합격자 등록 기간 (2일차)" },
  { id: "ev-0212", date: "2027-02-12", title: "정시 최초 합격자 등록", time: "마감일", category: "register", desc: "정시모집 최초 합격자 등록 마감 (3일차)" }
];

// 저장돼 있던 옛 접수 일정(1.4~1.9, 잘못된 마감일)을 현재 일정으로 교체. 직접 추가한 일정은 그대로 둡니다.
const RETIRED_EVENT_IDS = ["ev-0104", "ev-0105", "ev-0106", "ev-0107", "ev-0108", "ev-0109"];

function replaceRetiredEvents(events) {
  const kept = events.filter((ev) => !RETIRED_EVENT_IDS.includes(ev.id));
  if (kept.length === events.length) return events;
  const have = new Set(kept.map((ev) => ev.id));
  const fresh = SCHEDULE_DEFAULT_EVENTS.filter((ev) => ev.id.startsWith("ev-apply-") && !have.has(ev.id));
  return kept.concat(fresh.map((ev) => ({ ...ev })));
}
