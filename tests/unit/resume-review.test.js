const test = require("node:test");
const assert = require("node:assert/strict");
const { reviewResume } = require("../../app/lib/resumeReview");
const { mergeAi } = require("../../app/lib/resumeAnalyzer");

const GOOD = `Asha Example asha@example.com github.com/asha-example Education B.Tech Computer Science CGPA 8.9/10
Experience Built a scheduling tool in Python used by 1200 users. Reduced report time by 40%. Led a team of students. Designed SQL
dashboards. Improved test coverage to 85%. Projects Developed a React app. Skills Python SQL React Docker Git Research Published one paper.`;

test("a detailed resume beats a thin one", () => {
  const good = reviewResume(GOOD);
  const thin = reviewResume("I am a student looking for a chance to study abroad and learn many new things.");
  assert.ok(good.overallScore > thin.overallScore + 30);
  assert.ok(thin.weaknesses.some((w) => w.point === "No links"));
});

test("short skill names do not match inside other words", () => {
  const { skillsFound } = reviewResume("Research report writer from Rajasthan. JavaScript only.");
  assert.ok(!skillsFound.includes("R"));
  assert.ok(!skillsFound.includes("Java"));
  assert.ok(skillsFound.includes("JavaScript"));
});

test("an AI reply with the wrong shape cannot replace good fields", () => {
  const base = reviewResume(GOOD);
  const merged = mergeAi(base, { overallScore: "ninety", academicScore: 400, strengths: "great", summary: 5 }, "Test");
  assert.equal(merged.overallScore, base.overallScore);
  assert.equal(merged.academicScore, 100);
  assert.deepEqual(merged.strengths, base.strengths);
  assert.equal(merged.summary, base.summary);
});

test("each fix says what it is worth, and all of them together reach the promised score", () => {
  const thin = reviewResume("I am a student looking for a chance to study abroad and learn many new things.");
  assert.ok(thin.weaknesses.every((w, i, all) => w.gain >= 0 && (!i || all[i - 1].gain >= w.gain)));
  assert.ok(thin.possibleScore > thin.overallScore && thin.possibleScore <= 100);
  const { overallScore, weaknesses } = reviewResume(GOOD);
  const link = weaknesses.find((w) => w.point === "No links");
  assert.equal(link, undefined);
  assert.equal(reviewResume(GOOD.replace("github.com/asha-example", "")).weaknesses.find((w) => w.point === "No links").gain, overallScore - reviewResume(GOOD.replace("github.com/asha-example", "")).overallScore);
});
