// 2027학년도 정시 입시분석표 데이터 (명시적 필드 객체 구조 + 런타임 스키마 검증)
const DATA_META = {
  snapshotDate: "2026-12-11",
  snapshotLabel: "2026.12.11",
  examDate: "2026.11.19",
  sourceLabel: "실채점 입시분석표 (구간 분류 기준)",
  totalApplicants: 466277
};

const TOTAL_APPLICANTS = DATA_META.totalApplicants;
const VALID_GROUPS = ["가", "나", "다", "수시이월"];
const PAST_YEARS = ["2511", "2411", "2311", "2211", "2111"];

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
  }
};

const RAW_ADMISSION_RECORDS = [
  { id: "EWHA-초등교육과-가", univ: "이화여자대학교", shortUniv: "이화여대", univType: "★교대", major: "초등교육과", group: "가", status: "적정점수 이상", suneung: 949.97, naesin: 0.00, myScore: 949.97, myPct: 2.594, rank: 12095, cutProper: 946.69, cutExpected: 940.92, cutBold: 926.68, pctProper: 3.07, pctExpected: 4.00, pctBold: 6.86, quota: 16, pastPass: [5.60, 5.93, 6.07, 9.37, 3.12], past70: [4.93, 5.23, 5.23, 8.28, 2.50] },
  { id: "KU-불어불문학과[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "불어불문학과[교과]", group: "가", status: "예상점수 이상", suneung: 514.51, naesin: 196.00, myScore: 710.51, myPct: 2.440, rank: 11379, cutProper: 714.03, cutExpected: 710.26, cutBold: 707.00, pctProper: 1.83, pctExpected: 2.53, pctBold: 3.21, quota: 5, pastPass: [2.98, 3.48, 3.87, null, null], past70: [2.53, 3.26, 3.44, null, null] },
  { id: "KU-서어서문학과[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "서어서문학과[교과]", group: "가", status: "예상점수 이상", suneung: 514.51, naesin: 196.00, myScore: 710.51, myPct: 2.440, rank: 11379, cutProper: 714.11, cutExpected: 710.36, cutBold: 707.05, pctProper: 1.81, pctExpected: 2.51, pctBold: 3.19, quota: 7, pastPass: [2.84, 3.52, 3.84, null, null], past70: [2.77, 3.06, 3.36, null, null] },
  { id: "KU-언어학과[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "언어학과[교과]", group: "가", status: "예상점수 이상", suneung: 514.51, naesin: 196.00, myScore: 710.51, myPct: 2.440, rank: 11379, cutProper: 714.18, cutExpected: 710.38, cutBold: 706.58, pctProper: 1.79, pctExpected: 2.51, pctBold: 3.29, quota: 4, pastPass: [2.99, 4.47, null, null, null], past70: [2.54, 4.47, null, null, null] },
  { id: "KU-역사교육과[교과]-가", univ: "고려대학교", shortUniv: "고려대", univType: "고려대", major: "역사교육과[교과]", group: "가", status: "예상점수 이상", suneung: 514.51, naesin: 196.00, myScore: 710.51, myPct: 2.440, rank: 11379, cutProper: 714.18, cutExpected: 710.34, cutBold: 705.57, pctProper: 1.79, pctExpected: 2.51, pctBold: 3.55, quota: 4, pastPass: [4.44, 2.76, null, null, null], past70: [3.84, 2.76, null, null, null] },
  { id: "SGU-경영학부-나", univ: "서강대학교", shortUniv: "서강대", univType: "서강대", major: "경영학부", group: "나", status: "예상점수 이상", suneung: 496.83, naesin: 0.00, myScore: 496.83, myPct: 2.386, rank: 11128, cutProper: 498.59, cutExpected: 496.81, cutBold: 495.13, pctProper: 1.93, pctExpected: 2.42, pctBold: 2.91, quota: 90, pastPass: [3.49, 3.52, 3.11, 3.79, 3.47], past70: [2.69, 2.84, 3.04, 3.32, 3.24] },
  { id: "SGU-경제학과-나", univ: "서강대학교", shortUniv: "서강대", univType: "서강대", major: "경제학과", group: "나", status: "예상점수 이상", suneung: 496.83, naesin: 0.00, myScore: 496.83, myPct: 2.386, rank: 11128, cutProper: 498.49, cutExpected: 496.70, cutBold: 495.05, pctProper: 1.95, pctExpected: 2.45, pctBold: 2.97, quota: 57, pastPass: [2.90, 3.65, 3.17, 3.69, 3.47], past70: [2.42, 2.81, 2.90, 3.26, 3.14] },
  { id: "SGU-글로벌한국학부-나", univ: "서강대학교", shortUniv: "서강대", univType: "서강대", major: "글로벌한국학부", group: "나", status: "예상점수 이상", suneung: 496.83, naesin: 0.00, myScore: 496.83, myPct: 2.386, rank: 11128, cutProper: 498.94, cutExpected: 496.44, cutBold: 492.95, pctProper: 1.84, pctExpected: 2.52, pctBold: 3.61, quota: 7, pastPass: [3.13, 3.52, 4.58, null, null], past70: [3.09, 3.23, 4.31, null, null] },
  { id: "SGU-기계공학과-나", univ: "서강대학교", shortUniv: "서강대", univType: "서강대", major: "기계공학과", group: "나", status: "예상점수 이상", suneung: 496.83, naesin: 0.00, myScore: 496.83, myPct: 2.386, rank: 11128, cutProper: 499.38, cutExpected: 496.65, cutBold: 491.75, pctProper: 1.74, pctExpected: 2.46, pctBold: 3.97, quota: 25, pastPass: [2.86, 4.29, 2.70, 2.74, 4.37], past70: [2.29, 2.67, 2.64, 2.54, 2.73] },
  { id: "SGU-물리학과-나", univ: "서강대학교", shortUniv: "서강대", univType: "서강대", major: "물리학과", group: "나", status: "예상점수 이상", suneung: 496.83, naesin: 0.00, myScore: 496.83, myPct: 2.386, rank: 11128, cutProper: 499.47, cutExpected: 496.80, cutBold: 493.25, pctProper: 1.72, pctExpected: 2.42, pctBold: 3.52, quota: 16, pastPass: [4.66, 2.89, 3.08, 2.96, 2.99], past70: [3.20, 2.53, 3.06, 2.77, 2.96] },
  { id: "SGU-사회과학부-나", univ: "서강대학교", shortUniv: "서강대", univType: "서강대", major: "사회과학부", group: "나", status: "예상점수 이상", suneung: 496.83, naesin: 0.00, myScore: 496.83, myPct: 2.386, rank: 11128, cutProper: 497.63, cutExpected: 495.46, cutBold: 492.28, pctProper: 2.18, pctExpected: 2.80, pctBold: 3.80, quota: 22, pastPass: [3.09, 4.93, 3.58, 3.75, 4.97], past70: [2.69, 3.70, 3.58, 3.59, 3.95] },
  { id: "SGU-생명과학과-나", univ: "서강대학교", shortUniv: "서강대", univType: "서강대", major: "생명과학과", group: "나", status: "예상점수 이상", suneung: 496.83, naesin: 0.00, myScore: 496.83, myPct: 2.386, rank: 11128, cutProper: 499.69, cutExpected: 495.20, cutBold: 487.95, pctProper: 1.68, pctExpected: 2.87, pctBold: 5.48, quota: 16, pastPass: [3.94, 2.81, 4.08, 3.61, 4.85], past70: [2.79, 2.46, 3.69, 3.19, 3.49] },
  { id: "SGU-수학과-나", univ: "서강대학교", shortUniv: "서강대", univType: "서강대", major: "수학과", group: "나", status: "예상점수 이상", suneung: 496.83, naesin: 0.00, myScore: 496.83, myPct: 2.386, rank: 11128, cutProper: 498.65, cutExpected: 495.73, cutBold: 491.07, pctProper: 1.92, pctExpected: 2.73, pctBold: 4.22, quota: 17, pastPass: [3.10, 3.56, 3.52, 3.19, 3.42], past70: [2.83, 2.57, 2.94, 2.96, 2.64] },
  { id: "SGU-영문학부-나", univ: "서강대학교", shortUniv: "서강대", univType: "서강대", major: "영문학부", group: "나", status: "예상점수 이상", suneung: 496.83, naesin: 0.00, myScore: 496.83, myPct: 2.386, rank: 11128, cutProper: 497.60, cutExpected: 495.34, cutBold: 493.26, pctProper: 2.19, pctExpected: 2.83, pctBold: 3.52, quota: 27, pastPass: [3.22, 3.73, 4.26, 4.52, 4.32], past70: [2.82, 3.52, 3.99, 4.07, 4.24] },
  { id: "SGU-유럽문화학과-나", univ: "서강대학교", shortUniv: "서강대", univType: "서강대", major: "유럽문화학과", group: "나", status: "예상점수 이상", suneung: 496.83, naesin: 0.00, myScore: 496.83, myPct: 2.386, rank: 11128, cutProper: 497.32, cutExpected: 494.87, cutBold: 492.45, pctProper: 2.28, pctExpected: 2.99, pctBold: 3.79, quota: 18, pastPass: [2.95, 3.38, 4.39, 4.29, 4.67], past70: [2.94, 3.36, 4.15, 4.21, 4.63] },
  { id: "SGU-인공지능학과-나", univ: "서강대학교", shortUniv: "서강대", univType: "서강대", major: "인공지능학과", group: "나", status: "예상점수 이상", suneung: 496.83, naesin: 0.00, myScore: 496.83, myPct: 2.386, rank: 11128, cutProper: 499.09, cutExpected: 496.37, cutBold: 490.59, pctProper: 1.80, pctExpected: 2.54, pctBold: 4.42, quota: 10, pastPass: [2.55, 3.66, 2.31, 3.13, null], past70: [1.74, 3.05, 2.03, 2.54, null] },
  { id: "SGU-인문학부-나", univ: "서강대학교", shortUniv: "서강대", univType: "서강대", major: "인문학부", group: "나", status: "예상점수 이상", suneung: 496.83, naesin: 0.00, myScore: 496.83, myPct: 2.386, rank: 11128, cutProper: 497.56, cutExpected: 495.15, cutBold: 493.23, pctProper: 2.24, pctExpected: 2.90, pctBold: 3.53, quota: 37, pastPass: [3.22, 4.32, 4.01, 4.17, 4.66], past70: [2.94, 3.28, 3.92, 4.00, 4.36] },
  { id: "SGU-자유전공학부(AI기반)-다", univ: "서강대학교", shortUniv: "서강대", univType: "서강대", major: "자유전공학부(AI기반)", group: "다", status: "예상점수 이상", suneung: 496.83, naesin: 0.00, myScore: 496.83, myPct: 2.386, rank: 11128, cutProper: 499.74, cutExpected: 496.50, cutBold: 493.26, pctProper: 1.66, pctExpected: 2.50, pctBold: 3.51, quota: 36, pastPass: [2.33, 2.80, null, null, null], past70: [1.89, 2.52, null, null, null] },
  { id: "SGU-자유전공학부(SCIENCE기반)-다", univ: "서강대학교", shortUniv: "서강대", univType: "서강대", major: "자유전공학부(SCIENCE기반)", group: "다", status: "예상점수 이상", suneung: 496.83, naesin: 0.00, myScore: 496.83, myPct: 2.386, rank: 11128, cutProper: 499.74, cutExpected: 496.50, cutBold: 493.26, pctProper: 1.66, pctExpected: 2.50, pctBold: 3.51, quota: 25, pastPass: [2.17, 3.21, null, null, null], past70: [1.98, 2.91, null, null, null] },
  { id: "SGU-전자공학과-나", univ: "서강대학교", shortUniv: "서강대", univType: "서강대", major: "전자공학과", group: "나", status: "예상점수 이상", suneung: 496.83, naesin: 0.00, myScore: 496.83, myPct: 2.386, rank: 11128, cutProper: 499.91, cutExpected: 496.52, cutBold: 490.64, pctProper: 1.60, pctExpected: 2.49, pctBold: 4.40, quota: 24, pastPass: [2.26, 3.56, 3.24, 2.01, 3.20], past70: [1.65, 3.05, 2.15, 1.94, 2.39] },
  { id: "SGU-중국문화학과-나", univ: "서강대학교", shortUniv: "서강대", univType: "서강대", major: "중국문화학과", group: "나", status: "예상점수 이상", suneung: 496.83, naesin: 0.00, myScore: 496.83, myPct: 2.386, rank: 11128, cutProper: 497.60, cutExpected: 495.38, cutBold: 492.84, pctProper: 2.19, pctExpected: 2.82, pctBold: 3.64, quota: 13, pastPass: [3.22, 3.32, 4.58, 4.24, 4.77], past70: [3.06, 3.21, 4.28, 4.17, 4.71] },
  { id: "SGU-지식융합미디어학부-나", univ: "서강대학교", shortUniv: "서강대", univType: "서강대", major: "지식융합미디어학부", group: "나", status: "예상점수 이상", suneung: 496.83, naesin: 0.00, myScore: 496.83, myPct: 2.386, rank: 11128, cutProper: 497.84, cutExpected: 496.00, cutBold: 493.94, pctProper: 2.11, pctExpected: 2.67, pctBold: 3.27, quota: 28, pastPass: [3.37, 3.94, 3.56, 3.59, 3.77], past70: [2.64, 3.14, 3.41, 3.43, 3.54] },
  { id: "SGU-화학과-나", univ: "서강대학교", shortUniv: "서강대", univType: "서강대", major: "화학과", group: "나", status: "예상점수 이상", suneung: 496.83, naesin: 0.00, myScore: 496.83, myPct: 2.386, rank: 11128, cutProper: 499.14, cutExpected: 496.54, cutBold: 494.02, pctProper: 1.78, pctExpected: 2.49, pctBold: 3.26, quota: 17, pastPass: [2.59, 3.66, 3.25, 3.10, 3.16], past70: [2.29, 3.05, 3.01, 2.96, 2.96] },
  { id: "SKKU-건축학과-수시이월", univ: "성균관대학교", shortUniv: "성균관대", univType: "성균관", major: "건축학과", group: "수시이월", status: "예상점수 이상", suneung: 962.75, naesin: 0.00, myScore: 962.75, myPct: 2.082, rank: 9706, cutProper: 965.69, cutExpected: 954.67, cutBold: 939.83, pctProper: 1.85, pctExpected: 2.94, pctBold: 4.37, quota: 0, pastPass: [null, null, null, null, 4.72], past70: [null, null, null, null, 4.72] },
  { id: "SKKU-경영학과-나", univ: "성균관대학교", shortUniv: "성균관대", univType: "성균관", major: "경영학과", group: "나", status: "적정점수 이상", suneung: 970.08, naesin: 0.00, myScore: 970.08, myPct: 1.480, rank: 6902, cutProper: 962.61, cutExpected: 955.00, cutBold: 948.17, pctProper: 2.07, pctExpected: 2.76, pctBold: 3.44, quota: 77, pastPass: [2.74, 4.02, 3.37, 5.13, 4.05], past70: [2.36, 3.12, 3.27, 3.82, 3.85] },
  { id: "SKKU-공학계열-나", univ: "성균관대학교", shortUniv: "성균관대", univType: "성균관", major: "공학계열", group: "나", status: "예상점수 이상", suneung: 958.75, naesin: 0.00, myScore: 958.75, myPct: 2.274, rank: 10605, cutProper: 963.95, cutExpected: 955.33, cutBold: 944.32, pctProper: 1.86, pctExpected: 2.55, pctBold: 3.63, quota: 272, pastPass: [2.52, 2.85, 2.78, 3.41, 3.79], past70: [2.21, 2.28, 2.63, 3.03, 3.14] },
  { id: "SKKU-글로벌경영학과-다", univ: "성균관대학교", shortUniv: "성균관대", univType: "성균관", major: "글로벌경영학과", group: "다", status: "예상점수 이상", suneung: 657.02, naesin: 0.00, myScore: 657.02, myPct: 1.779, rank: 8293, cutProper: 662.27, cutExpected: 656.75, cutBold: 651.10, pctProper: 1.12, pctExpected: 1.85, pctBold: 2.95, quota: 44, pastPass: [1.72, 1.87, 2.70, 3.21, 4.40], past70: [1.62, 1.74, 2.38, 3.16, 2.64] },
  { id: "SKKU-글로벌경제학과-다", univ: "성균관대학교", shortUniv: "성균관대", univType: "성균관", major: "글로벌경제학과", group: "다", status: "예상점수 이상", suneung: 655.56, naesin: 0.00, myScore: 655.56, myPct: 2.057, rank: 9594, cutProper: 658.76, cutExpected: 655.25, cutBold: 650.13, pctProper: 1.63, pctExpected: 2.13, pctBold: 3.08, quota: 30, pastPass: [2.42, 5.32, 3.43, 3.45, 3.26], past70: [2.04, 3.39, 2.95, 3.04, 3.09] },
  { id: "SKKU-글로벌리더학부-나", univ: "성균관대학교", shortUniv: "성균관대", univType: "성균관", major: "글로벌리더학부", group: "나", status: "예상점수 이상", suneung: 962.75, naesin: 0.00, myScore: 962.75, myPct: 1.875, rank: 8741, cutProper: 966.46, cutExpected: 961.60, cutBold: 955.69, pctProper: 1.59, pctExpected: 2.09, pctBold: 2.60, quota: 23, pastPass: [3.27, 3.16, 2.92, 3.25, 4.00], past70: [2.60, 2.54, 2.56, 3.19, 2.95] },
  { id: "SKKU-바이오신약규제과학과-나", univ: "성균관대학교", shortUniv: "성균관대", univType: "성균관", major: "바이오신약규제과학과", group: "나", status: "예상점수 이상", suneung: 962.75, naesin: 0.00, myScore: 962.75, myPct: 2.082, rank: 9706, cutProper: 965.63, cutExpected: 954.50, cutBold: 939.52, pctProper: 1.86, pctExpected: 2.96, pctBold: 4.43, quota: 16, pastPass: [2.23, null, null, null, null], past70: [1.64, null, null, null, null] },
  { id: "SKKU-사회과학계열-가", univ: "성균관대학교", shortUniv: "성균관대", univType: "성균관", major: "사회과학계열", group: "가", status: "예상점수 이상", suneung: 654.85, naesin: 0.00, myScore: 654.85, myPct: 1.879, rank: 8742, cutProper: 655.11, cutExpected: 651.04, cutBold: 647.33, pctProper: 1.90, pctExpected: 2.58, pctBold: 3.34, quota: 196, pastPass: [3.16, 4.38, 3.84, 4.02, 4.34], past70: [2.85, 3.79, 3.63, 3.83, 3.88] },
  { id: "SKKU-영상학과-나", univ: "성균관대학교", shortUniv: "성균관대", univType: "성균관", major: "영상학과", group: "나", status: "적정점수 이상", suneung: 958.75, naesin: 0.00, myScore: 958.75, myPct: 2.098, rank: 9753, cutProper: 957.34, cutExpected: 949.75, cutBold: 941.78, pctProper: 2.24, pctExpected: 2.93, pctBold: 3.62, quota: 15, pastPass: [3.14, 4.27, 4.15, 4.77, 5.37], past70: [2.95, 3.80, 4.00, 4.49, 4.50] },
  { id: "SKKU-의상학과-가", univ: "성균관대학교", shortUniv: "성균관대", univType: "성균관", major: "의상학과", group: "가", status: "적정점수 이상", suneung: 657.07, naesin: 0.00, myScore: 657.07, myPct: 1.704, rank: 7926, cutProper: 653.61, cutExpected: 649.68, cutBold: 645.21, pctProper: 2.30, pctExpected: 3.12, pctBold: 4.24, quota: 15, pastPass: [3.15, 3.98, 4.90, 4.89, 5.71], past70: [3.09, 3.84, 4.59, 4.83, 5.10] },
  { id: "SKKU-인문과학계열-나", univ: "성균관대학교", shortUniv: "성균관대", univType: "성균관", major: "인문과학계열", group: "나", status: "적정점수 이상", suneung: 962.75, naesin: 0.00, myScore: 962.75, myPct: 1.875, rank: 8741, cutProper: 960.31, cutExpected: 953.27, cutBold: 945.68, pctProper: 2.18, pctExpected: 2.87, pctBold: 3.56, quota: 168, pastPass: [3.27, 4.27, 4.61, 4.90, 5.12], past70: [2.95, 3.84, 4.37, 4.58, 4.87] },
  { id: "EWHA-간호학부-다", univ: "이화여자대학교", shortUniv: "이화여대", univType: "이화여", major: "간호학부", group: "다", status: "예상점수 이상", suneung: 950.53, naesin: 0.00, myScore: 950.53, myPct: 3.198, rank: 14912, cutProper: 951.36, cutExpected: 944.78, cutBold: 937.97, pctProper: 3.11, pctExpected: 4.21, pctBold: 5.49, quota: 29, pastPass: [4.39, 5.33, 6.47, 6.66, 6.73], past70: [3.83, 4.71, 6.15, 5.94, 6.31] },
  { id: "EWHA-과학교육과-나", univ: "이화여자대학교", shortUniv: "이화여대", univType: "이화여", major: "과학교육과", group: "나", status: "적정점수 이상", suneung: 950.53, naesin: 0.00, myScore: 950.53, myPct: 3.093, rank: 14423, cutProper: 947.49, cutExpected: 939.66, cutBold: 933.43, pctProper: 3.67, pctExpected: 5.09, pctBold: 6.23, quota: 43, pastPass: [5.58, 5.76, 6.95, 6.67, 7.76], past70: [4.87, 5.05, 6.44, 6.60, 7.27] },
  { id: "EWHA-교육공학과-나", univ: "이화여자대학교", shortUniv: "이화여대", univType: "이화여", major: "교육공학과", group: "나", status: "적정점수 이상", suneung: 949.97, naesin: 0.00, myScore: 949.97, myPct: 2.594, rank: 12095, cutProper: 942.84, cutExpected: 936.72, cutBold: 930.61, pctProper: 3.66, pctExpected: 4.80, pctBold: 5.92, quota: 14, pastPass: [6.16, 7.68, 6.56, 6.11, 6.62], past70: [5.32, 6.72, 6.10, 5.61, 5.85] },
  { id: "EWHA-교육학과-나", univ: "이화여자대학교", shortUniv: "이화여대", univType: "이화여", major: "교육학과", group: "나", status: "적정점수 이상", suneung: 949.97, naesin: 0.00, myScore: 949.97, myPct: 2.594, rank: 12095, cutProper: 941.83, cutExpected: 935.96, cutBold: 930.50, pctProper: 3.78, pctExpected: 4.92, pctBold: 5.96, quota: 12, pastPass: [6.17, 6.94, 6.86, 6.52, 5.82], past70: [5.34, 6.09, 6.43, 5.79, 5.61] },
  { id: "EWHA-국어교육과-가", univ: "이화여자대학교", shortUniv: "이화여대", univType: "이화여", major: "국어교육과", group: "가", status: "적정점수 이상", suneung: 949.97, naesin: 0.00, myScore: 949.97, myPct: 2.594, rank: 12095, cutProper: 941.86, cutExpected: 935.97, cutBold: 930.53, pctProper: 3.77, pctExpected: 4.92, pctBold: 5.95, quota: 12, pastPass: [5.95, 6.69, 6.65, 6.90, 7.56], past70: [5.19, 5.85, 6.29, 6.36, 5.31] },
  { id: "EWHA-뇌인지과학부/인문-나", univ: "이화여자대학교", shortUniv: "이화여대", univType: "이화여", major: "뇌인지과학부/인문", group: "나", status: "적정점수 이상", suneung: 949.97, naesin: 0.00, myScore: 949.97, myPct: 2.594, rank: 12095, cutProper: 949.66, cutExpected: 943.22, cutBold: 933.72, pctProper: 2.64, pctExpected: 3.62, pctBold: 5.36, quota: 5, pastPass: [4.57, 6.96, 4.74, 4.28, 9.06], past70: [3.94, 6.11, 3.63, 3.95, 7.00] },
  { id: "EWHA-뇌인지과학부/자연-나", univ: "이화여자대학교", shortUniv: "이화여대", univType: "이화여", major: "뇌인지과학부/자연", group: "나", status: "예상점수 이상", suneung: 950.53, naesin: 0.00, myScore: 950.53, myPct: 3.093, rank: 14423, cutProper: 950.70, cutExpected: 944.03, cutBold: 934.90, pctProper: 3.13, pctExpected: 4.21, pctBold: 5.90, quota: 16, pastPass: [3.28, 4.57, 5.15, 7.47, 11.85], past70: [2.73, 4.02, 4.45, 6.29, 9.96] },
  { id: "EWHA-사회과교육과-나", univ: "이화여자대학교", shortUniv: "이화여대", univType: "이화여", major: "사회과교육과", group: "나", status: "적정점수 이상", suneung: 949.97, naesin: 0.00, myScore: 949.97, myPct: 2.594, rank: 12095, cutProper: 943.57, cutExpected: 937.54, cutBold: 932.57, pctProper: 3.53, pctExpected: 4.61, pctBold: 5.57, quota: 35, pastPass: [5.95, 6.69, 6.49, 6.03, 6.12], past70: [5.19, 5.87, 6.34, 5.95, 5.84] },
  { id: "EWHA-수학교육과-가", univ: "이화여자대학교", shortUniv: "이화여대", univType: "이화여", major: "수학교육과", group: "가", status: "적정점수 이상", suneung: 950.53, naesin: 0.00, myScore: 950.53, myPct: 3.093, rank: 14423, cutProper: 948.43, cutExpected: 940.51, cutBold: 934.49, pctProper: 3.55, pctExpected: 4.92, pctBold: 5.94, quota: 13, pastPass: [5.04, 5.49, 6.77, 6.20, 7.39], past70: [4.48, 4.71, 6.33, 5.78, 6.86] },
  { id: "EWHA-영어교육과-나", univ: "이화여자대학교", shortUniv: "이화여대", univType: "이화여", major: "영어교육과", group: "나", status: "적정점수 이상", suneung: 949.97, naesin: 0.00, myScore: 949.97, myPct: 2.594, rank: 12095, cutProper: 943.34, cutExpected: 937.08, cutBold: 930.77, pctProper: 3.59, pctExpected: 4.73, pctBold: 5.87, quota: 18, pastPass: [5.55, 6.69, 8.70, 6.20, 6.08], past70: [4.89, 5.87, 5.97, 5.95, 5.81] },
  { id: "EWHA-유아교육과-나", univ: "이화여자대학교", shortUniv: "이화여대", univType: "이화여", major: "유아교육과", group: "나", status: "적정점수 이상", suneung: 949.97, naesin: 0.00, myScore: 949.97, myPct: 2.594, rank: 12095, cutProper: 942.74, cutExpected: 936.62, cutBold: 930.85, pctProper: 3.67, pctExpected: 4.82, pctBold: 5.85, quota: 16, pastPass: [6.36, 6.98, 7.08, 6.47, 6.44], past70: [5.49, 6.16, 6.72, 6.41, 6.28] },
  { id: "EWHA-융합전자반도체공학부(지능형반도체공학)-나", univ: "이화여자대학교", shortUniv: "이화여대", univType: "이화여", major: "융합전자반도체공학부(지능형반도체공학)", group: "나", status: "예상점수 이상", suneung: 950.53, naesin: 0.00, myScore: 950.53, myPct: 3.093, rank: 14423, cutProper: 950.73, cutExpected: 941.75, cutBold: 931.38, pctProper: 3.12, pctExpected: 4.69, pctBold: 6.70, quota: 37, pastPass: [4.44, 6.84, 6.10, null, null], past70: [3.83, 5.94, 5.46, null, null] },
  { id: "EWHA-인공지능데이터사이언스학부/인문-다", univ: "이화여자대학교", shortUniv: "이화여대", univType: "이화여", major: "인공지능데이터사이언스학부/인문", group: "다", status: "적정점수 이상", suneung: 949.97, naesin: 0.00, myScore: 949.97, myPct: 2.594, rank: 12095, cutProper: 947.17, cutExpected: 941.05, cutBold: 932.43, pctProper: 3.01, pctExpected: 3.96, pctBold: 5.63, quota: 22, pastPass: [4.56, 5.26, null, null, 3.47], past70: [3.92, 4.68, null, null, 3.02] },
  { id: "EWHA-인공지능데이터사이언스학부/자연-다", univ: "이화여자대학교", shortUniv: "이화여대", univType: "이화여", major: "인공지능데이터사이언스학부/자연", group: "다", status: "예상점수 이상", suneung: 950.53, naesin: 0.00, myScore: 950.53, myPct: 3.093, rank: 14423, cutProper: 951.25, cutExpected: 943.50, cutBold: 936.09, pctProper: 3.06, pctExpected: 4.29, pctBold: 5.68, quota: 51, pastPass: [4.54, 4.80, null, null, 6.08], past70: [3.90, 4.15, null, null, 5.28] },
  { id: "EWHA-통합선발/인문-나", univ: "이화여자대학교", shortUniv: "이화여대", univType: "이화여", major: "통합선발/인문", group: "나", status: "적정점수 이상", suneung: 949.97, naesin: 0.00, myScore: 949.97, myPct: 2.594, rank: 12095, cutProper: 945.19, cutExpected: 939.14, cutBold: 934.43, pctProper: 3.28, pctExpected: 4.31, pctBold: 5.23, quota: 174, pastPass: [5.17, 5.88, 6.22, 6.88, 5.44], past70: [4.49, 5.17, 5.25, 5.24, 4.87] },
  { id: "EWHA-통합선발/자연-나", univ: "이화여자대학교", shortUniv: "이화여대", univType: "이화여", major: "통합선발/자연", group: "나", status: "적정점수 이상", suneung: 950.53, naesin: 0.00, myScore: 950.53, myPct: 3.093, rank: 14423, cutProper: 949.16, cutExpected: 941.78, cutBold: 935.55, pctProper: 3.42, pctExpected: 4.68, pctBold: 5.79, quota: 149, pastPass: [5.03, 5.52, 6.31, 6.16, 7.22], past70: [4.46, 4.75, 5.48, 5.69, 6.40] },
  { id: "EWHA-특수교육과-나", univ: "이화여자대학교", shortUniv: "이화여대", univType: "이화여", major: "특수교육과", group: "나", status: "적정점수 이상", suneung: 949.97, naesin: 0.00, myScore: 949.97, myPct: 2.594, rank: 12095, cutProper: 940.81, cutExpected: 934.16, cutBold: 928.70, pctProper: 4.03, pctExpected: 5.28, pctBold: 6.32, quota: 15, pastPass: [6.49, 7.43, 7.94, 6.71, 6.72], past70: [5.58, 6.37, 6.71, 6.52, 6.46] },
  { id: "CAU-AI학과-가", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "AI학과", group: "가", status: "예상점수 이상", suneung: 679.13, naesin: 100.00, myScore: 779.13, myPct: 2.867, rank: 13366, cutProper: 781.93, cutExpected: 776.88, cutBold: 771.92, pctProper: 2.34, pctExpected: 3.32, pctBold: 4.56, quota: 19, pastPass: [4.26, 3.64, 3.98, 3.64, 4.05], past70: [4.10, 3.38, 3.44, 3.52, 3.88] },
  { id: "CAU-간호학과/인문-나", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "간호학과/인문", group: "나", status: "적정점수 이상", suneung: 678.22, naesin: 100.00, myScore: 778.22, myPct: 2.374, rank: 10969, cutProper: 770.96, cutExpected: 765.20, cutBold: 756.91, pctProper: 3.93, pctExpected: 5.35, pctBold: 8.17, quota: 50, pastPass: [7.63, 5.83, 5.40, 6.25, 6.06], past70: [5.23, 5.14, 5.11, 5.98, 5.63] },
  { id: "CAU-간호학과/자연-나", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "간호학과/자연", group: "나", status: "적정점수 이상", suneung: 679.13, naesin: 100.00, myScore: 779.13, myPct: 2.867, rank: 13366, cutProper: 775.33, cutExpected: 769.77, cutBold: 763.62, pctProper: 3.63, pctExpected: 5.02, pctBold: 6.60, quota: 40, pastPass: [4.70, 4.84, 5.72, 8.06, 6.46], past70: [4.14, 4.32, 5.48, 6.14, 6.02] },
  { id: "CAU-건축학부-나", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "건축학부", group: "나", status: "적정점수 이상", suneung: 679.13, naesin: 100.00, myScore: 779.13, myPct: 2.867, rank: 13366, cutProper: 778.66, cutExpected: 774.32, cutBold: 769.43, pctProper: 2.95, pctExpected: 3.89, pctBold: 5.09, quota: 35, pastPass: [4.07, 4.84, 4.73, 5.12, null], past70: [3.71, 4.29, 4.67, 4.87, null] },
  { id: "CAU-경영학부(경영학)-다", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "경영학부(경영학)", group: "다", status: "적정점수 이상", suneung: 678.22, naesin: 100.00, myScore: 778.22, myPct: 2.374, rank: 10969, cutProper: 777.86, cutExpected: 773.50, cutBold: 770.94, pctProper: 2.48, pctExpected: 3.29, pctBold: 3.94, quota: 211, pastPass: [4.17, 5.05, 4.73, 5.01, 5.18], past70: [4.08, 4.43, 4.42, 4.78, 4.92] },
  { id: "CAU-경영학부(글로벌금융)-가", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "경영학부(글로벌금융)", group: "가", status: "적정점수 이상", suneung: 678.22, naesin: 100.00, myScore: 778.22, myPct: 2.374, rank: 10969, cutProper: 776.69, cutExpected: 772.68, cutBold: 769.69, pctProper: 2.68, pctExpected: 3.50, pctBold: 4.29, quota: 24, pastPass: [4.22, 5.65, 4.89, 6.58, 4.95], past70: [3.93, 5.07, 4.61, 5.02, 4.67] },
  { id: "CAU-경제학부-나", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "경제학부", group: "나", status: "적정점수 이상", suneung: 678.22, naesin: 100.00, myScore: 778.22, myPct: 2.374, rank: 10969, cutProper: 776.47, cutExpected: 772.38, cutBold: 769.07, pctProper: 2.75, pctExpected: 3.58, pctBold: 4.45, quota: 54, pastPass: [4.32, 7.01, 4.93, 6.15, null], past70: [3.83, 6.17, 4.87, 5.52, null] },
  { id: "CAU-공공인재학부-가", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "공공인재학부", group: "가", status: "적정점수 이상", suneung: 678.22, naesin: 100.00, myScore: 778.22, myPct: 2.374, rank: 10969, cutProper: 775.69, cutExpected: 771.52, cutBold: 767.52, pctProper: 2.89, pctExpected: 3.78, pctBold: 4.83, quota: 54, pastPass: [5.07, 5.62, 5.40, 5.63, 5.83], past70: [4.32, 5.03, 5.33, 5.35, 5.70] },
  { id: "CAU-공연영상창작학부(영화)-나", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "공연영상창작학부(영화)", group: "나", status: "적정점수 이상", suneung: 679.80, naesin: 100.00, myScore: 779.80, myPct: 2.306, rank: 10754, cutProper: 774.36, cutExpected: 770.94, cutBold: 764.81, pctProper: 3.30, pctExpected: 4.12, pctBold: 5.54, quota: 22, pastPass: [4.35, 5.87, 6.87, 6.73, 6.56], past70: [4.20, 5.06, 6.04, 6.42, 6.21] },
  { id: "CAU-광고홍보학과-나", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "광고홍보학과", group: "나", status: "적정점수 이상", suneung: 678.22, naesin: 100.00, myScore: 778.22, myPct: 2.374, rank: 10969, cutProper: 775.88, cutExpected: 771.79, cutBold: 768.23, pctProper: 2.83, pctExpected: 3.68, pctBold: 4.66, quota: 17, pastPass: [4.44, 5.92, 5.56, 7.27, null], past70: [4.19, 5.25, 5.26, 5.43, null] },
  { id: "CAU-교육학과-나", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "교육학과", group: "나", status: "적정점수 이상", suneung: 690.12, naesin: 100.00, myScore: 790.12, myPct: 1.859, rank: 8653, cutProper: 786.60, cutExpected: 782.62, cutBold: 778.41, pctProper: 2.44, pctExpected: 3.22, pctBold: 4.16, quota: 12, pastPass: [2.88, 4.72, 5.92, 6.06, null], past70: [2.74, 3.99, 5.74, 5.97, null] },
  { id: "CAU-국어국문학과-가", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "국어국문학과", group: "가", status: "적정점수 이상", suneung: 690.12, naesin: 100.00, myScore: 790.12, myPct: 1.859, rank: 8653, cutProper: 786.41, cutExpected: 782.82, cutBold: 778.85, pctProper: 2.47, pctExpected: 3.18, pctBold: 4.04, quota: 14, pastPass: [3.02, 3.99, 5.98, 5.96, null], past70: [2.86, 3.43, 5.75, 5.76, null] },
  { id: "CAU-국제물류학과-가", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "국제물류학과", group: "가", status: "적정점수 이상", suneung: 678.22, naesin: 100.00, myScore: 778.22, myPct: 2.374, rank: 10969, cutProper: 776.75, cutExpected: 772.70, cutBold: 770.02, pctProper: 2.66, pctExpected: 3.49, pctBold: 4.20, quota: 15, pastPass: [4.23, 5.89, 5.28, 5.38, null], past70: [4.15, 5.23, 5.10, 5.26, null] },
  { id: "CAU-기계공학부-가", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "기계공학부", group: "가", status: "예상점수 이상", suneung: 679.13, naesin: 100.00, myScore: 779.13, myPct: 2.867, rank: 13366, cutProper: 780.24, cutExpected: 775.65, cutBold: 771.05, pctProper: 2.64, pctExpected: 3.57, pctBold: 4.73, quota: 70, pastPass: [3.32, 4.20, 4.34, 4.76, 4.14], past70: [2.97, 3.52, 4.19, 4.34, 4.03] },
  { id: "CAU-도시계획부동산학과-나", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "도시계획부동산학과", group: "나", status: "적정점수 이상", suneung: 678.22, naesin: 100.00, myScore: 778.22, myPct: 2.374, rank: 10969, cutProper: 775.71, cutExpected: 771.57, cutBold: 767.60, pctProper: 2.88, pctExpected: 3.77, pctBold: 4.82, quota: 18, pastPass: [4.87, 5.50, 5.52, 5.67, null], past70: [4.42, 4.91, 5.30, 5.52, null] },
  { id: "CAU-문헌정보학과-나", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "문헌정보학과", group: "나", status: "적정점수 이상", suneung: 678.22, naesin: 100.00, myScore: 778.22, myPct: 2.374, rank: 10969, cutProper: 774.56, cutExpected: 770.92, cutBold: 766.89, pctProper: 3.05, pctExpected: 3.96, pctBold: 4.99, quota: 14, pastPass: [4.87, 5.68, 5.82, 5.97, null], past70: [4.57, 5.09, 5.76, 5.87, null] },
  { id: "CAU-물리학과-나", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "물리학과", group: "나", status: "예상점수 이상", suneung: 679.13, naesin: 100.00, myScore: 779.13, myPct: 2.867, rank: 13366, cutProper: 779.54, cutExpected: 774.99, cutBold: 768.60, pctProper: 2.79, pctExpected: 3.73, pctBold: 5.31, quota: 16, pastPass: [3.74, 5.78, 4.71, 4.78, null], past70: [3.43, 4.06, 4.53, 4.45, null] },
  { id: "CAU-미디어커뮤니케이션학부-가", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "미디어커뮤니케이션학부", group: "가", status: "적정점수 이상", suneung: 678.22, naesin: 100.00, myScore: 778.22, myPct: 2.374, rank: 10969, cutProper: 773.92, cutExpected: 770.06, cutBold: 765.79, pctProper: 3.22, pctExpected: 4.19, pctBold: 5.23, quota: 24, pastPass: [4.95, 5.68, 5.70, 7.42, 5.67], past70: [4.53, 5.09, 5.10, 5.53, 5.56] },
  { id: "CAU-사회기반시스템공학부(건설환경플랜트공학)-나", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "사회기반시스템공학부(건설환경플랜트공학)", group: "나", status: "적정점수 이상", suneung: 679.13, naesin: 100.00, myScore: 779.13, myPct: 2.867, rank: 13366, cutProper: 777.83, cutExpected: 773.22, cutBold: 763.37, pctProper: 3.14, pctExpected: 4.14, pctBold: 6.70, quota: 22, pastPass: [4.77, 4.99, 4.72, 5.00, null], past70: [3.46, 3.98, 4.62, 4.96, null] },
  { id: "CAU-사회기반시스템공학부(도시시스템공학)-나", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "사회기반시스템공학부(도시시스템공학)", group: "나", status: "적정점수 이상", suneung: 679.13, naesin: 100.00, myScore: 779.13, myPct: 2.867, rank: 13366, cutProper: 778.84, cutExpected: 774.46, cutBold: 758.13, pctProper: 2.93, pctExpected: 3.86, pctBold: 8.43, quota: 12, pastPass: [3.29, 14.35, 5.07, 4.73, null], past70: [3.15, 13.63, 4.38, 4.47, null] },
  { id: "CAU-사회복지학부-나", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "사회복지학부", group: "나", status: "적정점수 이상", suneung: 678.22, naesin: 100.00, myScore: 778.22, myPct: 2.374, rank: 10969, cutProper: 773.35, cutExpected: 769.65, cutBold: 764.84, pctProper: 3.32, pctExpected: 4.31, pctBold: 5.48, quota: 19, pastPass: [4.57, 7.01, 6.17, 8.06, null], past70: [4.48, 6.17, 5.81, 6.18, null] },
  { id: "CAU-사회학과-나", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "사회학과", group: "나", status: "적정점수 이상", suneung: 678.22, naesin: 100.00, myScore: 778.22, myPct: 2.374, rank: 10969, cutProper: 773.44, cutExpected: 769.70, cutBold: 765.17, pctProper: 3.31, pctExpected: 4.28, pctBold: 5.35, quota: 21, pastPass: [4.77, 6.34, 6.58, 6.11, null], past70: [4.39, 5.56, 5.36, 5.72, null] },
  { id: "CAU-산업보안학과/인문-수시이월", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "산업보안학과/인문", group: "수시이월", status: "적정점수 이상", suneung: 678.22, naesin: 100.00, myScore: 778.22, myPct: 2.374, rank: 10969, cutProper: 777.14, cutExpected: 772.98, cutBold: 768.56, pctProper: 2.61, pctExpected: 3.42, pctBold: 4.56, quota: 0, pastPass: [null, null, null, 4.11, null], past70: [null, null, null, 3.49, null] },
  { id: "CAU-산업보안학과/자연-나", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "산업보안학과/자연", group: "나", status: "예상점수 이상", suneung: 679.13, naesin: 100.00, myScore: 779.13, myPct: 2.867, rank: 13366, cutProper: 781.78, cutExpected: 776.37, cutBold: 770.37, pctProper: 2.38, pctExpected: 3.41, pctBold: 4.88, quota: 28, pastPass: [3.88, 4.72, 3.44, 3.90, 3.95], past70: [2.94, 4.40, 3.29, 3.73, 3.75] },
  { id: "CAU-생명과학과-가", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "생명과학과", group: "가", status: "예상점수 이상", suneung: 679.13, naesin: 100.00, myScore: 779.13, myPct: 2.867, rank: 13366, cutProper: 780.55, cutExpected: 776.04, cutBold: 771.10, pctProper: 2.61, pctExpected: 3.48, pctBold: 4.72, quota: 19, pastPass: [3.35, 4.59, 4.27, 4.68, null], past70: [3.24, 3.54, 4.06, 4.49, null] },
  { id: "CAU-소프트웨어학부-다", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "소프트웨어학부", group: "다", status: "예상점수 이상", suneung: 679.13, naesin: 100.00, myScore: 779.13, myPct: 2.867, rank: 13366, cutProper: 782.40, cutExpected: 777.20, cutBold: 772.93, pctProper: 2.30, pctExpected: 3.25, pctBold: 4.22, quota: 86, pastPass: [2.84, 3.37, 3.44, 4.29, 3.66], past70: [2.69, 3.09, 3.02, 3.95, 3.37] },
  { id: "CAU-수학과-가", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "수학과", group: "가", status: "적정점수 이상", suneung: 679.13, naesin: 100.00, myScore: 779.13, myPct: 2.867, rank: 13366, cutProper: 779.04, cutExpected: 774.63, cutBold: 769.85, pctProper: 2.90, pctExpected: 3.84, pctBold: 5.00, quota: 16, pastPass: [3.95, 4.06, 4.73, 4.57, null], past70: [3.32, 3.51, 4.60, 4.45, null] },
  { id: "CAU-심리학과-가", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "심리학과", group: "가", status: "적정점수 이상", suneung: 678.22, naesin: 100.00, myScore: 778.22, myPct: 2.374, rank: 10969, cutProper: 775.40, cutExpected: 771.18, cutBold: 766.85, pctProper: 2.95, pctExpected: 3.87, pctBold: 5.00, quota: 19, pastPass: [5.61, 6.05, 5.36, 5.54, null], past70: [4.53, 5.38, 5.30, 5.45, null] },
  { id: "CAU-아시아문화학부(일본어문학)-나", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "아시아문화학부(일본어문학)", group: "나", status: "적정점수 이상", suneung: 690.12, naesin: 100.00, myScore: 790.12, myPct: 1.859, rank: 8653, cutProper: 785.46, cutExpected: 781.99, cutBold: 777.73, pctProper: 2.63, pctExpected: 3.36, pctBold: 4.29, quota: 10, pastPass: [3.46, 4.77, 6.08, 6.89, null], past70: [3.32, 4.07, 5.90, 6.24, null] },
  { id: "CAU-아시아문화학부(중국어문학)-나", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "아시아문화학부(중국어문학)", group: "나", status: "적정점수 이상", suneung: 690.12, naesin: 100.00, myScore: 790.12, myPct: 1.859, rank: 8653, cutProper: 786.28, cutExpected: 782.62, cutBold: 778.62, pctProper: 2.50, pctExpected: 3.22, pctBold: 4.09, quota: 12, pastPass: [3.49, 4.04, 6.15, 6.61, null], past70: [3.20, 3.44, 6.05, 6.49, null] },
  { id: "CAU-에너지시스템공학부-나", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "에너지시스템공학부", group: "나", status: "적정점수 이상", suneung: 679.13, naesin: 100.00, myScore: 779.13, myPct: 2.867, rank: 13366, cutProper: 778.70, cutExpected: 774.35, cutBold: 757.95, pctProper: 2.95, pctExpected: 3.89, pctBold: 8.55, quota: 33, pastPass: [4.49, 6.66, 3.96, 4.11, null], past70: [3.24, 4.05, 3.87, 3.90, null] },
  { id: "CAU-역사학과-나", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "역사학과", group: "나", status: "적정점수 이상", suneung: 690.12, naesin: 100.00, myScore: 790.12, myPct: 1.859, rank: 8653, cutProper: 785.56, cutExpected: 781.50, cutBold: 777.16, pctProper: 2.61, pctExpected: 3.47, pctBold: 4.39, quota: 12, pastPass: [3.46, 4.70, 6.32, 6.97, null], past70: [3.23, 3.97, 6.02, 6.27, null] },
  { id: "CAU-영어교육과-나", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "영어교육과", group: "나", status: "적정점수 이상", suneung: 690.12, naesin: 100.00, myScore: 790.12, myPct: 1.859, rank: 8653, cutProper: 785.65, cutExpected: 782.29, cutBold: 778.55, pctProper: 2.60, pctExpected: 3.33, pctBold: 4.11, quota: 20, pastPass: [3.31, 4.68, 6.03, 6.25, 5.88], past70: [3.03, 3.94, 5.72, 6.03, 5.82] },
  { id: "CAU-영어영문학과-가", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "영어영문학과", group: "가", status: "적정점수 이상", suneung: 690.12, naesin: 100.00, myScore: 790.12, myPct: 1.859, rank: 8653, cutProper: 785.46, cutExpected: 781.98, cutBold: 778.12, pctProper: 2.63, pctExpected: 3.37, pctBold: 4.24, quota: 34, pastPass: [3.80, 4.66, 6.04, 6.29, null], past70: [3.46, 3.91, 5.92, 5.99, null] },
  { id: "CAU-유럽문화학부(독일어문학)-수시이월", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "유럽문화학부(독일어문학)", group: "수시이월", status: "적정점수 이상", suneung: 690.12, naesin: 100.00, myScore: 790.12, myPct: 1.859, rank: 8653, cutProper: 785.46, cutExpected: 781.99, cutBold: 778.05, pctProper: 2.63, pctExpected: 3.36, pctBold: 4.25, quota: 0, pastPass: [null, null, 6.08, 6.82, null], past70: [null, null, 6.00, 6.69, null] },
  { id: "CAU-유럽문화학부(러시아어문학)-수시이월", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "유럽문화학부(러시아어문학)", group: "수시이월", status: "적정점수 이상", suneung: 690.12, naesin: 100.00, myScore: 790.12, myPct: 1.859, rank: 8653, cutProper: 785.57, cutExpected: 781.47, cutBold: 777.05, pctProper: 2.61, pctExpected: 3.47, pctBold: 4.40, quota: 0, pastPass: [null, null, 6.52, 6.89, null], past70: [null, null, 6.41, 6.64, null] },
  { id: "CAU-유럽문화학부(프랑스어문학)-수시이월", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "유럽문화학부(프랑스어문학)", group: "수시이월", status: "적정점수 이상", suneung: 690.12, naesin: 100.00, myScore: 790.12, myPct: 1.859, rank: 8653, cutProper: 785.49, cutExpected: 781.79, cutBold: 777.68, pctProper: 2.62, pctExpected: 3.40, pctBold: 4.30, quota: 0, pastPass: [null, null, 6.24, 6.97, null], past70: [null, null, 5.88, 6.44, null] },
  { id: "CAU-유아교육과-나", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "유아교육과", group: "나", status: "적정점수 이상", suneung: 690.12, naesin: 100.00, myScore: 790.12, myPct: 1.859, rank: 8653, cutProper: 784.62, cutExpected: 780.71, cutBold: 773.53, pctProper: 2.79, pctExpected: 3.66, pctBold: 5.32, quota: 10, pastPass: [3.65, 4.89, 6.52, 6.97, null], past70: [3.59, 4.14, 6.39, 6.82, null] },
  { id: "CAU-융합공학부-수시이월", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "융합공학부", group: "수시이월", status: "예상점수 이상", suneung: 679.13, naesin: 100.00, myScore: 779.13, myPct: 2.867, rank: 13366, cutProper: 782.36, cutExpected: 777.15, cutBold: 772.89, pctProper: 2.31, pctExpected: 3.25, pctBold: 4.24, quota: 0, pastPass: [null, null, 3.76, 4.79, null], past70: [null, null, 3.65, 4.47, null] },
  { id: "CAU-응용통계학과-가", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "응용통계학과", group: "가", status: "예상점수 이상", suneung: 678.22, naesin: 100.00, myScore: 778.22, myPct: 2.374, rank: 10969, cutProper: 778.41, cutExpected: 774.53, cutBold: 769.54, pctProper: 2.35, pctExpected: 3.06, pctBold: 4.36, quota: 14, pastPass: [4.13, 4.32, 4.60, 4.66, null], past70: [3.67, 3.82, 4.47, 4.44, null] },
  { id: "CAU-정치국제학과-가", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "정치국제학과", group: "가", status: "적정점수 이상", suneung: 678.22, naesin: 100.00, myScore: 778.22, myPct: 2.374, rank: 10969, cutProper: 774.54, cutExpected: 770.91, cutBold: 766.85, pctProper: 3.05, pctExpected: 3.97, pctBold: 5.00, quota: 20, pastPass: [4.87, 5.95, 5.66, 5.84, null], past70: [4.39, 5.31, 5.32, 5.61, null] },
  { id: "CAU-창의ICT공과대학-다", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "창의ICT공과대학", group: "다", status: "예상점수 이상", suneung: 679.13, naesin: 100.00, myScore: 779.13, myPct: 2.867, rank: 13366, cutProper: 782.41, cutExpected: 777.21, cutBold: 772.96, pctProper: 2.30, pctExpected: 3.24, pctBold: 4.21, quota: 150, pastPass: [2.79, 3.24, null, null, 3.62], past70: [2.55, 3.01, null, null, 3.42] },
  { id: "CAU-철학과-나", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "철학과", group: "나", status: "적정점수 이상", suneung: 690.12, naesin: 100.00, myScore: 790.12, myPct: 1.859, rank: 8653, cutProper: 785.48, cutExpected: 781.85, cutBold: 777.68, pctProper: 2.62, pctExpected: 3.38, pctBold: 4.30, quota: 12, pastPass: [3.53, 4.75, 6.15, 6.95, null], past70: [3.03, 4.04, 6.02, 6.31, null] },
  { id: "CAU-체육교육과-나", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대예", major: "체육교육과", group: "나", status: "적정점수 이상", suneung: 613.44, naesin: 0.00, myScore: 613.44, myPct: 1.859, rank: 8653, cutProper: 605.60, cutExpected: 601.56, cutBold: 597.16, pctProper: 3.52, pctExpected: 4.46, pctBold: 5.93, quota: 15, pastPass: [4.82, 3.73, 8.76, 8.41, 9.06], past70: [4.14, 3.22, 7.59, 7.77, 7.95] },
  { id: "CAU-화학공학과-가", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "화학공학과", group: "가", status: "예상점수 이상", suneung: 679.13, naesin: 100.00, myScore: 779.13, myPct: 2.867, rank: 13366, cutProper: 780.13, cutExpected: 775.46, cutBold: 766.80, pctProper: 2.67, pctExpected: 3.61, pctBold: 5.68, quota: 33, pastPass: [3.95, 6.79, 3.90, 3.93, 4.46], past70: [3.30, 4.00, 3.88, 3.79, 4.07] },
  { id: "CAU-화학과-나", univ: "중앙대학교", shortUniv: "중앙대", univType: "중앙대", major: "화학과", group: "나", status: "예상점수 이상", suneung: 679.13, naesin: 100.00, myScore: 779.13, myPct: 2.867, rank: 13366, cutProper: 780.33, cutExpected: 775.77, cutBold: 771.14, pctProper: 2.63, pctExpected: 3.53, pctBold: 4.70, quota: 16, pastPass: [3.47, 3.59, 4.65, 4.51, null], past70: [3.12, 3.41, 4.64, 4.39, null] },
  { id: "HYU-간호학과-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "간호학과", group: "가", status: "예상점수 이상", suneung: 840.98, naesin: 0.00, myScore: 840.98, myPct: 2.474, rank: 11537, cutProper: 843.29, cutExpected: 837.19, cutBold: 830.24, pctProper: 2.14, pctExpected: 3.05, pctBold: 4.40, quota: 13, pastPass: [3.89, 3.61, 4.75, 4.08, 4.46], past70: [3.11, 3.39, 3.99, 3.83, 3.74] },
  { id: "HYU-건설환경공학과-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "건설환경공학과", group: "가", status: "예상점수 이상", suneung: 840.98, naesin: 0.00, myScore: 840.98, myPct: 2.718, rank: 12673, cutProper: 845.04, cutExpected: 839.32, cutBold: 833.55, pctProper: 2.23, pctExpected: 3.02, pctBold: 4.05, quota: 22, pastPass: [3.95, 3.16, 3.59, 3.49, 3.54], past70: [3.25, 2.92, 3.52, 3.36, 3.38] },
  { id: "HYU-건축공학부-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "건축공학부", group: "가", status: "예상점수 이상", suneung: 840.98, naesin: 0.00, myScore: 840.98, myPct: 2.718, rank: 12673, cutProper: 846.61, cutExpected: 840.29, cutBold: 835.12, pctProper: 1.97, pctExpected: 2.87, pctBold: 3.73, quota: 17, pastPass: [3.30, 2.95, 3.46, 3.80, 3.75], past70: [3.03, 2.84, 3.18, 3.16, 3.02] },
  { id: "HYU-건축학부-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "건축학부", group: "가", status: "예상점수 이상", suneung: 840.98, naesin: 0.00, myScore: 840.98, myPct: 2.718, rank: 12673, cutProper: 845.92, cutExpected: 839.87, cutBold: 834.06, pctProper: 2.08, pctExpected: 2.93, pctBold: 3.92, quota: 18, pastPass: [3.30, 4.69, 3.52, 3.53, 3.34], past70: [3.08, 2.88, 3.45, 3.30, 2.10] },
  { id: "HYU-경영학부-나", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "경영학부", group: "나", status: "예상점수 이상", suneung: 844.67, naesin: 0.00, myScore: 844.67, myPct: 2.404, rank: 11208, cutProper: 847.79, cutExpected: 843.00, cutBold: 837.46, pctProper: 2.03, pctExpected: 2.65, pctBold: 3.46, quota: 71, pastPass: [4.03, 4.02, 4.36, 4.10, 4.07], past70: [3.56, 3.55, 4.05, 3.92, 4.04] },
  { id: "HYU-경제금융학부-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "경제금융학부", group: "가", status: "예상점수 이상", suneung: 844.67, naesin: 0.00, myScore: 844.67, myPct: 2.404, rank: 11208, cutProper: 846.97, cutExpected: 842.20, cutBold: 834.72, pctProper: 2.10, pctExpected: 2.76, pctBold: 3.88, quota: 52, pastPass: [3.66, 3.79, 3.90, 6.97, 4.12], past70: [3.26, 3.25, 3.73, 3.96, 3.90] },
  { id: "HYU-관광학부-나", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "관광학부", group: "나", status: "예상점수 이상", suneung: 847.52, naesin: 0.00, myScore: 847.52, myPct: 2.265, rank: 10561, cutProper: 850.02, cutExpected: 846.12, cutBold: 841.93, pctProper: 1.94, pctExpected: 2.48, pctBold: 3.04, quota: 14, pastPass: [3.06, 4.04, 3.94, 4.44, 4.66], past70: [2.90, 3.50, 3.81, 4.11, 4.18] },
  { id: "HYU-교육공학과-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "교육공학과", group: "가", status: "예상점수 이상", suneung: 847.52, naesin: 0.00, myScore: 847.52, myPct: 2.265, rank: 10561, cutProper: 849.39, cutExpected: 844.38, cutBold: 839.49, pctProper: 2.04, pctExpected: 2.72, pctBold: 3.39, quota: 9, pastPass: [3.88, 4.22, 4.27, 5.19, 4.58], past70: [3.30, 3.67, 4.11, 4.28, 4.45] },
  { id: "HYU-교육학과-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "교육학과", group: "가", status: "적정점수 이상", suneung: 847.52, naesin: 0.00, myScore: 847.52, myPct: 2.265, rank: 10561, cutProper: 847.46, cutExpected: 842.11, cutBold: 835.82, pctProper: 2.30, pctExpected: 3.02, pctBold: 4.08, quota: 9, pastPass: [4.00, 5.54, 4.96, 4.55, 4.82], past70: [3.33, 4.90, 4.50, 4.41, 4.78] },
  { id: "HYU-국어교육과-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "국어교육과", group: "가", status: "예상점수 이상", suneung: 847.52, naesin: 0.00, myScore: 847.52, myPct: 2.265, rank: 10561, cutProper: 848.80, cutExpected: 843.59, cutBold: 838.91, pctProper: 2.10, pctExpected: 2.80, pctBold: 3.52, quota: 10, pastPass: [3.55, 3.93, 4.75, 4.75, 5.39], past70: [3.42, 3.40, 4.48, 4.53, 4.40] },
  { id: "HYU-국어국문학과-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "국어국문학과", group: "가", status: "예상점수 이상", suneung: 847.52, naesin: 0.00, myScore: 847.52, myPct: 2.265, rank: 10561, cutProper: 848.17, cutExpected: 842.91, cutBold: 838.24, pctProper: 2.21, pctExpected: 2.90, pctBold: 3.59, quota: 13, pastPass: [3.41, 4.61, 5.01, 5.17, 5.29], past70: [3.35, 3.96, 4.49, 4.78, 4.94] },
  { id: "HYU-국제학부-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "국제학부", group: "가", status: "적정점수 이상", suneung: 847.52, naesin: 0.00, myScore: 847.52, myPct: 2.265, rank: 10561, cutProper: 846.10, cutExpected: 841.12, cutBold: 836.58, pctProper: 2.49, pctExpected: 3.17, pctBold: 3.88, quota: 9, pastPass: [4.54, 4.38, 4.89, 4.87, 6.20], past70: [3.25, 3.80, 4.02, 4.24, 5.31] },
  { id: "HYU-도시공학과-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "도시공학과", group: "가", status: "예상점수 이상", suneung: 840.98, naesin: 0.00, myScore: 840.98, myPct: 2.718, rank: 12673, cutProper: 845.88, cutExpected: 839.80, cutBold: 834.44, pctProper: 2.09, pctExpected: 2.94, pctBold: 3.85, quota: 16, pastPass: [3.00, 4.16, 3.31, 3.43, 4.03], past70: [2.93, 3.42, 3.26, 3.26, 3.97] },
  { id: "HYU-물리학과-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "물리학과", group: "가", status: "예상점수 이상", suneung: 840.98, naesin: 0.00, myScore: 840.98, myPct: 2.718, rank: 12673, cutProper: 846.68, cutExpected: 840.32, cutBold: 830.06, pctProper: 1.96, pctExpected: 2.87, pctBold: 4.81, quota: 15, pastPass: [3.18, 6.92, 3.40, 3.07, 3.58], past70: [2.81, 2.67, 3.15, 2.99, 2.99] },
  { id: "HYU-미디어커뮤니케이션학과-나", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "미디어커뮤니케이션학과", group: "나", status: "예상점수 이상", suneung: 847.52, naesin: 0.00, myScore: 847.52, myPct: 2.265, rank: 10561, cutProper: 849.89, cutExpected: 845.89, cutBold: 837.03, pctProper: 1.97, pctExpected: 2.52, pctBold: 3.84, quota: 17, pastPass: [2.78, 4.86, 3.95, 4.08, 4.76], past70: [2.76, 4.14, 3.47, 3.86, 4.35] },
  { id: "HYU-사학과-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "사학과", group: "가", status: "적정점수 이상", suneung: 847.52, naesin: 0.00, myScore: 847.52, myPct: 2.265, rank: 10561, cutProper: 847.13, cutExpected: 841.43, cutBold: 835.82, pctProper: 2.36, pctExpected: 3.10, pctBold: 4.08, quota: 9, pastPass: [5.49, 4.65, 4.80, 4.87, 7.15], past70: [3.61, 3.99, 4.63, 4.78, 5.46] },
  { id: "HYU-사회학과-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "사회학과", group: "가", status: "예상점수 이상", suneung: 847.52, naesin: 0.00, myScore: 847.52, myPct: 2.265, rank: 10561, cutProper: 848.99, cutExpected: 843.73, cutBold: 837.26, pctProper: 2.08, pctExpected: 2.78, pctBold: 3.81, quota: 13, pastPass: [4.19, 4.95, 4.33, 5.89, 4.59], past70: [3.30, 4.25, 4.19, 5.21, 4.25] },
  { id: "HYU-수학교육과-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "수학교육과", group: "가", status: "예상점수 이상", suneung: 840.98, naesin: 0.00, myScore: 840.98, myPct: 2.718, rank: 12673, cutProper: 843.08, cutExpected: 837.45, cutBold: 825.23, pctProper: 2.47, pctExpected: 3.35, pctBold: 5.76, quota: 8, pastPass: [3.11, 7.57, 3.96, 3.33, 3.31], past70: [2.90, 5.00, 3.40, 3.03, 3.29] },
  { id: "HYU-스포츠매니지먼트전공-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "스포츠매니지먼트전공", group: "가", status: "예상점수 이상", suneung: 842.01, naesin: 0.00, myScore: 842.01, myPct: 2.728, rank: 12719, cutProper: 845.63, cutExpected: 841.82, cutBold: 836.29, pctProper: 2.30, pctExpected: 2.85, pctBold: 3.70, quota: 17, pastPass: [3.45, 3.65, 4.19, 4.49, 5.26], past70: [2.85, 3.17, 3.55, 3.83, 2.54] },
  { id: "HYU-식품영양학과-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "식품영양학과", group: "가", status: "예상점수 이상", suneung: 840.98, naesin: 0.00, myScore: 840.98, myPct: 2.718, rank: 12673, cutProper: 843.31, cutExpected: 836.98, cutBold: 830.26, pctProper: 2.41, pctExpected: 3.42, pctBold: 4.74, quota: 9, pastPass: [3.30, 4.26, 3.70, null, null], past70: [3.12, 2.99, 3.62, null, null] },
  { id: "HYU-실내건축디자인학과-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "실내건축디자인학과", group: "가", status: "적정점수 이상", suneung: 844.67, naesin: 0.00, myScore: 844.67, myPct: 2.404, rank: 11208, cutProper: 840.79, cutExpected: 833.58, cutBold: 823.92, pctProper: 2.95, pctExpected: 4.12, pctBold: 5.96, quota: 9, pastPass: [5.15, 4.28, 6.04, null, null], past70: [3.34, 3.71, 4.69, null, null] },
  { id: "HYU-연극영화학과(영화)-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "연극영화학과(영화)", group: "가", status: "예상점수 이상", suneung: 847.52, naesin: 0.00, myScore: 847.52, myPct: 2.265, rank: 10561, cutProper: 848.17, cutExpected: 842.92, cutBold: 835.82, pctProper: 2.21, pctExpected: 2.90, pctBold: 4.08, quota: 10, pastPass: [3.88, 4.71, 5.15, 5.08, 5.49], past70: [3.67, 4.13, 4.86, 4.91, 5.09] },
  { id: "HYU-영어교육과-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "영어교육과", group: "가", status: "예상점수 이상", suneung: 847.52, naesin: 0.00, myScore: 847.52, myPct: 2.265, rank: 10561, cutProper: 848.16, cutExpected: 842.90, cutBold: 838.21, pctProper: 2.21, pctExpected: 2.90, pctBold: 3.60, quota: 11, pastPass: [3.88, 4.38, 4.67, 4.85, 5.07], past70: [3.72, 3.80, 4.48, 4.80, 4.63] },
  { id: "HYU-영어영문학과-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "영어영문학과", group: "가", status: "예상점수 이상", suneung: 847.52, naesin: 0.00, myScore: 847.52, myPct: 2.265, rank: 10561, cutProper: 848.56, cutExpected: 843.40, cutBold: 839.00, pctProper: 2.13, pctExpected: 2.83, pctBold: 3.51, quota: 24, pastPass: [3.49, 4.38, 4.91, 4.97, 5.22], past70: [3.37, 3.80, 4.38, 4.76, 4.66] },
  { id: "HYU-의류학과-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "의류학과", group: "가", status: "예상점수 이상", suneung: 844.67, naesin: 0.00, myScore: 844.67, myPct: 2.404, rank: 11208, cutProper: 847.85, cutExpected: 840.53, cutBold: 831.04, pctProper: 2.02, pctExpected: 2.97, pctBold: 4.58, quota: 8, pastPass: [3.71, 4.40, 5.74, null, null], past70: [3.54, 3.83, 4.49, null, null] },
  { id: "HYU-자원환경공학과-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "자원환경공학과", group: "가", status: "예상점수 이상", suneung: 840.98, naesin: 0.00, myScore: 840.98, myPct: 2.718, rank: 12673, cutProper: 846.67, cutExpected: 840.31, cutBold: 833.02, pctProper: 1.96, pctExpected: 2.87, pctBold: 4.14, quota: 13, pastPass: [3.13, 5.62, 3.21, 3.38, 3.54], past70: [2.96, 3.10, 3.18, 3.22, 3.49] },
  { id: "HYU-정책학과-나", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "정책학과", group: "나", status: "예상점수 이상", suneung: 847.52, naesin: 0.00, myScore: 847.52, myPct: 2.265, rank: 10561, cutProper: 849.89, cutExpected: 845.24, cutBold: 838.01, pctProper: 1.97, pctExpected: 2.56, pctBold: 3.63, quota: 33, pastPass: [3.36, 4.61, 4.19, 4.81, 4.39], past70: [3.08, 3.95, 3.71, 3.85, 4.08] },
  { id: "HYU-정치외교학과-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "정치외교학과", group: "가", status: "예상점수 이상", suneung: 847.52, naesin: 0.00, myScore: 847.52, myPct: 2.265, rank: 10561, cutProper: 849.75, cutExpected: 845.74, cutBold: 838.19, pctProper: 1.99, pctExpected: 2.54, pctBold: 3.60, quota: 14, pastPass: [4.96, 4.07, 3.88, 5.61, 4.65], past70: [3.72, 3.54, 3.86, 5.35, 4.65] },
  { id: "HYU-중어중문학과-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "중어중문학과", group: "가", status: "예상점수 이상", suneung: 847.52, naesin: 0.00, myScore: 847.52, myPct: 2.265, rank: 10561, cutProper: 847.94, cutExpected: 842.62, cutBold: 837.86, pctProper: 2.25, pctExpected: 2.95, pctBold: 3.66, quota: 19, pastPass: [3.70, 4.61, 4.85, 5.23, 5.36], past70: [3.62, 3.96, 4.63, 4.99, 5.31] },
  { id: "HYU-철학과-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "철학과", group: "가", status: "적정점수 이상", suneung: 847.52, naesin: 0.00, myScore: 847.52, myPct: 2.265, rank: 10561, cutProper: 846.14, cutExpected: 840.38, cutBold: 833.10, pctProper: 2.48, pctExpected: 3.26, pctBold: 4.53, quota: 7, pastPass: [3.70, 4.14, 5.29, 5.57, 8.52], past70: [3.42, 3.58, 4.56, 4.44, 5.73] },
  { id: "HYU-한양인터칼리지학부-다", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "한양인터칼리지학부", group: "다", status: "예상점수 이상", suneung: 844.67, naesin: 0.00, myScore: 844.67, myPct: 2.404, rank: 11208, cutProper: 848.02, cutExpected: 841.94, cutBold: 833.40, pctProper: 1.98, pctExpected: 2.78, pctBold: 4.15, quota: 50, pastPass: [2.88, 2.51, null, null, null], past70: [2.57, 2.04, null, null, null] },
  { id: "HYU-행정학과-나", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "행정학과", group: "나", status: "예상점수 이상", suneung: 847.52, naesin: 0.00, myScore: 847.52, myPct: 2.265, rank: 10561, cutProper: 850.91, cutExpected: 847.31, cutBold: 842.94, pctProper: 1.82, pctExpected: 2.32, pctBold: 2.89, quota: 17, pastPass: [3.62, 4.70, 3.46, 4.03, 4.18], past70: [3.00, 4.08, 3.16, 3.75, 3.30] },
  { id: "HYU-화학과-가", univ: "한양대학교", shortUniv: "한양대", univType: "한양대", major: "화학과", group: "가", status: "예상점수 이상", suneung: 840.98, naesin: 0.00, myScore: 840.98, myPct: 2.718, rank: 12673, cutProper: 846.67, cutExpected: 840.31, cutBold: 835.16, pctProper: 1.96, pctExpected: 2.87, pctBold: 3.72, quota: 19, pastPass: [3.18, 4.16, 3.21, 3.27, 3.31], past70: [2.78, 3.43, 3.11, 3.08, 2.67] }
];

// 데이터 무결성·스키마·중복 ID 검증 및 정규화
function buildValidatedAdmissionData(records) {
  const seenIds = new Set();
  const warnings = [];
  const valid = [];

  if (!Array.isArray(records)) {
    warnings.push("RAW_ADMISSION_RECORDS가 배열이 아닙니다.");
    return { data: valid, warnings };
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
    const pastStats = {
      validYears: validPass.length,
      passWithinCount: validPass.filter((v) => rec.myPct <= v).length,
      valid70Years: valid70.length,
      top70WithinCount: valid70.filter((v) => rec.myPct <= v).length,
      latestPass,
      belowLatestPass: latestPass !== null && rec.myPct > latestPass,
      isSparsePast: validPass.length <= 2
    };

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
  return { data: valid, warnings };
}

const _builtAdmission = buildValidatedAdmissionData(RAW_ADMISSION_RECORDS);
const ADMISSION_DATA = _builtAdmission.data;
const DATA_VALIDATION_WARNINGS = _builtAdmission.warnings;

// 빠른 O(1) 조회용 ID 맵
const ADMISSION_BY_ID = new Map(ADMISSION_DATA.map((d) => [d.id, d]));

// 추천 원서접수 포트폴리오 프리셋 (안정적 ID 직접 참조)
const PRESET_PLANS = [
  {
    id: "plan-a",
    code: "플랜 A",
    title: "대학 간판 극대화형 (고려대 [교과] 도전)",
    subtitle: "나·다군 적정 구간 확보 후 가군 고려대 [교과] 공략",
    slotIds: {
      "가": "KU-불어불문학과[교과]-가",
      "나": "SKKU-경영학과-나",
      "다": "CAU-경영학부(경영학)-다"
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
    }
  });
});

const UNIVERSITY_ORDER = ["고려대", "서강대", "성균관대", "한양대", "중앙대", "이화여대"];

// =========================================================================
// 2026 수능 후 정시 일정 & To-Do 플래너 기본 데이터
// =========================================================================
const SCHEDULE_MILESTONES = [
  { label: "수능성적 발표", date: "2026-12-11", tone: "announce" },
  { label: "정시 접수 시작", date: "2027-01-04", tone: "study" },
  { label: "정시 접수 마감", date: "2027-01-09", tone: "register" }
];

const SCHEDULE_DEFAULT_EVENTS = [
  // 2026년 11월
  { id: "ev-1119", date: "2026-11-19", title: "수능 (대학수학능력시험)", time: "08:40~17:45", category: "suneung", desc: "2027학년도 대학수학능력시험 응시일" },

  // 2026년 12월
  { id: "ev-1211", date: "2026-12-11", title: "수능성적 발표", time: "09:00", category: "announce", desc: "수능 성적통지표 발표 및 배부 (1일차)" },
  { id: "ev-1212", date: "2026-12-12", title: "수능성적 발표", time: "종일", category: "announce", desc: "수능 성적 확인 및 정시 환산점수 최종 점검 (2일차)" },

  // 2027년 1월
  { id: "ev-0104", date: "2027-01-04", title: "정시 접수", time: "시작일", category: "register", desc: "정시 모집 원서접수 (1일차)" },
  { id: "ev-0105", date: "2027-01-05", title: "정시 접수", time: "종일", category: "register", desc: "정시 모집 원서접수 (2일차)" },
  { id: "ev-0106", date: "2027-01-06", title: "정시 접수", time: "종일", category: "register", desc: "정시 모집 원서접수 (3일차)" },
  { id: "ev-0107", date: "2027-01-07", title: "정시 접수", time: "종일", category: "register", desc: "정시 모집 원서접수 (4일차)" },
  { id: "ev-0108", date: "2027-01-08", title: "정시 접수", time: "종일", category: "register", desc: "정시 모집 원서접수 (5일차)" },
  { id: "ev-0109", date: "2027-01-09", title: "정시 접수", time: "마감일", category: "register", desc: "정시 모집 원서접수 마감 (6일차)" }
];

const SCHEDULE_DEFAULT_TODOS = [
  { id: "td-6", text: "수능성적 발표 확인 및 성적통지표 발급 (12/11~12)", category: "발표/등록", dueDate: "2026-12-11", done: false },
  { id: "td-11", text: "정시 접수 원서 작성 및 전형료 결제 완료 (1/4~1/9)", category: "정시/기타", dueDate: "2027-01-04", done: false }
];