/** Rule-based portfolio review from a page's text, and the checklist used when a page cannot be read. */
const TECH = ["Python", "JavaScript", "TypeScript", "React", "Node", "Django", "Flask", "SQL", "PostgreSQL", "MongoDB", "TensorFlow", "PyTorch", "AWS", "Docker", "Figma", "Java", "C++", "HTML", "CSS"];
const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const CHECKLIST = [
  { action: "Say who you are in one line", detail: "Name, field and what you want to study next, at the top of the page." },
  { action: "Show three projects, best first", detail: "For each: the problem, what you did, the result, and a link." },
  { action: "Put a number on each result", detail: "Users, accuracy, time saved or marks. One is enough." },
  { action: "Make contact easy", detail: "An email address and a resume link that both work." },
  { action: "Open it on a phone", detail: "Many reviewers will. Check text size and that nothing is cut off." },
];

function reviewPortfolio(text) {
  const tests = {
    projects: /\bprojects?\b|\bcase stud(y|ies)\b/i.test(text),
    contact: /[\w.+-]+@[\w-]+\.\w+|\bcontact\b/i.test(text),
    resume: /\b(resume|cv|curriculum vitae)\b/i.test(text),
    code: /github\.com|gitlab\.com/i.test(text),
    numbers: (text.match(/\d+(\.\d+)?\s?(%|x\b|k\b|users|stars)/gi) || []).length >= 2,
    substance: text.split(/\s+/).length >= 200,
  };
  const tech = TECH.filter((t) => new RegExp(`(^|[^A-Za-z0-9])${escaped(t)}(?![A-Za-z0-9+])`, "i").test(text));
  const of10 = (...parts) => Math.round((parts.filter(Boolean).length / parts.length) * 10);
  const contentScore = of10(tests.projects, tests.substance, tests.numbers, tests.contact, tests.resume);
  const technicalScore = of10(tests.code, tests.projects, tech.length >= 2, tech.length >= 5);
  const tips = [
    !tests.projects && CHECKLIST[1],
    !tests.numbers && CHECKLIST[2],
    !tests.contact && CHECKLIST[3],
    !tests.resume && { action: "Link your resume", detail: "Reviewers want one page they can save." },
    !tests.code && { action: "Link your code", detail: "A public repository shows how you work." },
    !tests.substance && { action: "Add detail", detail: "There is little text to judge. Explain your best project properly." },
  ].filter(Boolean);
  return {
    source: "rules", contentScore, technicalScore, designScore: null,
    overallScore: Math.round((contentScore + technicalScore) / 2), techStackFound: tech,
    aiSummary: tips.length ? `${tips.length} thing${tips.length === 1 ? "" : "s"} to improve. Start with: ${tips[0].action.toLowerCase()}.` : "The essentials are all there.",
    improvementTips: tips,
  };
}

module.exports = { reviewPortfolio, CHECKLIST };
