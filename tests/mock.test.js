// 실행: node --test tests/*.test.js  (값은 모두 가짜)
const test = require("node:test");
const assert = require("node:assert");
require("../mock.js");

const row = (cells) => Object.entries(cells).reduce((r, [i, v]) => ((r[i] = v), r), []);

test("최근 입력으로 내위치·직전 대비·판정·환산등수를 계산한다", () => {
  const rows = [[], [], row({ 11: 46383, 15: 46384 }), [], row({ 1: "가", 2: "가대", 3: "가과", 5: 10, 6: 4, 7: 1, 11: 30, 12: 20, 13: 50, 15: 18, 16: 20, 17: 80 })];
  const plan = [row({ 1: "시나리오 1", 2: "가대 가과", 3: "없는 학과" })];
  const { depts, plans } = globalThis.MockApply.parseMockRows(rows, [], plan);
  const [d] = depts;
  assert.strictEqual(d.latest.date, "2026-12-28");
  assert.deepStrictEqual([d.latest.gap, d.delta, d.verdict, d.converted, d.spare], [2, 12, "적정", 9, 11]);
  assert.deepStrictEqual(plans, [{ label: "시나리오 1", picks: ["가대 가과"] }]);
});

test("공유 파일은 맞는 비밀번호로만 열린다", async () => {
  const { encryptShare, decryptShare, passwordProblem } = globalThis.MockApply;
  const file = await encryptShare({ depts: ["가짜"] }, "fake-pass-1234");
  assert.ok(!JSON.stringify(file).includes("가짜"));
  assert.deepStrictEqual(await decryptShare(file, "fake-pass-1234"), { depts: ["가짜"] });
  await assert.rejects(decryptShare(file, "fake-pass-9999"));
  assert.ok(passwordProblem("1234567890") && passwordProblem("abc") && !passwordProblem("fake-pass-1234"));
});
