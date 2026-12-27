// 실행: node --test tests/*.test.js  (점수는 모두 가짜 값)
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ctx = vm.createContext({ console: { warn() {} } });
vm.runInContext(
  fs.readFileSync(path.join(__dirname, "..", "data.js"), "utf8") +
    `;globalThis.api = { fmtProb, estimatePassProbability, deriveStatusFromScore, weightedGeoMean,
       buildValidatedAdmissionData, replaceRetiredEvents, addPeriodEvents, SCHEDULE_MILESTONES, SCHEDULE_DEFAULT_EVENTS };`,
  ctx
);
const api = ctx.api;
const plain = (v) => JSON.parse(JSON.stringify(v));

const cuts = { cutProper: 510, cutExpected: 500, cutBold: 490 };
const shown = (myScore) => api.fmtProb(api.estimatePassProbability({ ...cuts, myScore }).prob);

test("지원선과 같은 점수는 80% · 50% · 20%로 표시된다", () => {
  assert.deepStrictEqual([shown(510), shown(500), shown(490)], ["80%", "50%", "20%"]);
});

test("지원선 바로 아래 점수는 아래 구간으로 표시된다", () => {
  assert.deepStrictEqual([shown(509.9), shown(499.9), shown(489.9)], ["79%", "49%", "19%"]);
});

test("지원선 점수에 맞는 구간 이름", () => {
  const at = (myScore) => api.deriveStatusFromScore({ ...cuts, myScore });
  assert.strictEqual(at(510), "적정점수 이상");
  assert.strictEqual(at(500), "예상점수 이상");
  assert.strictEqual(at(490), "소신점수 이상");
  assert.strictEqual(at(489.99), "소신점수 미만");
});

test("지원선 순서가 어긋나면 확률을 내지 않는다", () => {
  assert.strictEqual(api.estimatePassProbability({ myScore: 500, cutProper: 500, cutExpected: 500, cutBold: 490 }), null);
});

test("가중 기하평균은 결측 연도를 빼고 다시 정규화한다", () => {
  assert.ok(Math.abs(api.weightedGeoMean([2, null, 8], [0.25, 0.5, 0.25]) - 4) < 1e-9);
  assert.strictEqual(api.weightedGeoMean([null], [1]), null);
});

test("점수 차이와 누백 여유를 계산한다", () => {
  const rec = {
    id: "T-1", group: "가", status: "예상점수 이상", suneung: 505, naesin: 0, myScore: 505, myPct: 10,
    rank: 1, ...cuts, pctProper: 8, pctExpected: 11, pctBold: 14, quota: 5
  };
  const [d] = api.buildValidatedAdmissionData([rec]).data;
  assert.deepStrictEqual(
    [d.scoreDiffProper, d.scoreDiffExpected, d.scoreDiffBold, d.pctMargin, d.pctMarginRel],
    [-5, 5, 15, -2, -0.2]
  );
});

test("원서접수는 1월 4~7일이고 1월 8일 이후 일정은 없다", () => {
  const dates = api.SCHEDULE_DEFAULT_EVENTS.filter((e) => e.id.startsWith("ev-apply-")).map((e) => e.date);
  assert.deepStrictEqual(plain(dates), ["2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07"]);
  const jan = api.SCHEDULE_MILESTONES.filter((m) => m.date.startsWith("2027-01")).map((m) => m.date);
  assert.deepStrictEqual(plain(jan), ["2027-01-04", "2027-01-06", "2027-01-07"]);
});

test("저장된 옛 접수 일정은 교체하고 직접 추가한 일정은 남긴다", () => {
  const stored = [
    { id: "ev-0109", date: "2027-01-09", title: "정시 접수" },
    { id: "custom-1", date: "2027-01-05", title: "메모" }
  ];
  const ids = plain(api.replaceRetiredEvents(stored).map((e) => e.id));
  assert.deepStrictEqual(ids, ["custom-1", "ev-apply-0104", "ev-apply-0105", "ev-apply-0106", "ev-apply-0107"]);
  const clean = [stored[1]];
  assert.strictEqual(api.replaceRetiredEvents(clean), clean);
});

test("저장된 일정에 전형·충원·추가모집 일정을 겹치지 않게 더한다", () => {
  const once = api.addPeriodEvents([{ id: "custom-1", date: "2027-01-05", title: "메모" }]);
  assert.deepStrictEqual(
    plain(once.slice(1).map((e) => e.date)),
    ["2027-01-11", "2027-01-18", "2027-01-25", "2027-02-13", "2027-02-18", "2027-02-19"]
  );
  assert.strictEqual(api.addPeriodEvents(once), once);
});
