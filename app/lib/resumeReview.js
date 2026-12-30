/**
 * A rule-based resume review. It reads the PDF's text and checks things a
 * reviewer would look for first. It needs no AI and gives the same answer
 * every time.
 */
const SECTIONS = {
  Education: /\b(education|academic (background|qualifications?))\b/i,
  Experience: /\b(experience|employment|internships?|work history)\b/i,
  Projects: /\bprojects?\b/i,
  Skills: /\b(skills|technologies|tools)\b/i,
  "Research or publications": /\b(research|publications?|papers?|thesis)\b/i,
  "Awards or activities": /\b(awards?|honou?rs|achievements|leadership|volunteer(ing)?|extracurricular)\b/i,
};
const VERBS = /\b(built|led|designed|developed|created|improved|reduced|increased|launched|managed|analy[sz]ed|implemented|published|taught|won|automated|researched|optimi[sz]ed|delivered|organi[sz]ed)\b/gi;
const SKILLS = [
  "Python", "Java", "JavaScript", "TypeScript", "C++", "C#", "SQL", "R", "MATLAB", "React", "Node.js", "Django", "Flask", "TensorFlow",
  "PyTorch", "Machine Learning", "Deep Learning", "Data Analysis", "Statistics", "Excel", "Tableau", "Power BI", "AWS", "Azure", "Docker",
  "Kubernetes", "Git", "Linux", "AutoCAD", "SolidWorks", "ANSYS", "Verilog", "Finance", "Marketing", "Accounting",
];

const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Letters on either side would make "R" match every word with an r in it.
const mentions = (text, skill) => new RegExp(`(^|[^A-Za-z0-9])${escaped(skill)}(?![A-Za-z0-9+#])`, skill.length < 3 ? "" : "i").test(text);

function score({ found, verbs, figures, skills, hasEmail, hasLink, lengthOk, marks }) {
  const academic = (found.includes("Education") ? 45 : 0) + (marks ? 30 : 0) + (found.includes("Research or publications") ? 25 : 0);
  const skillScore = Math.min(100, skills * 10 + (found.includes("Skills") ? 20 : 0));
  const experience = (found.includes("Experience") ? 40 : 0) + (found.includes("Projects") ? 20 : 0) + Math.min(40, figures * 8);
  const presentation = (hasEmail ? 20 : 0) + (hasLink ? 20 : 0) + (lengthOk ? 30 : 10) + Math.min(30, verbs * 5);
  return { academic, skillScore, experience, presentation, overall: Math.round((academic + skillScore + experience + presentation) / 4) };
}

function reviewResume(text) {
  const words = text.split(/\s+/).filter(Boolean).length;
  const found = Object.keys(SECTIONS).filter((name) => SECTIONS[name].test(text));
  const verbs = new Set((text.match(VERBS) || []).map((v) => v.toLowerCase())).size;
  const figures = (text.match(/\d+(\.\d+)?\s?(%|percent|x\b|k\b|lakh|crore|users|students|hours)/gi) || []).length;
  const skills = SKILLS.filter((s) => mentions(text, s));
  const hasEmail = /[\w.+-]+@[\w-]+\.[\w.]+/.test(text);
  const hasLink = /(github\.com|linkedin\.com|https?:\/\/)/i.test(text);
  const lengthOk = words >= 250 && words <= 900;

  const facts = { found, verbs, figures, skills: skills.length, hasEmail, hasLink, lengthOk, marks: /\b(c?gpa|percentage|%)\b|\d\.\d{1,2}\s?\/\s?(10|4)/i.test(text) };
  const { academic, skillScore, experience, presentation, overall } = score(facts);

  const strengths = [];
  const weaknesses = [];
  const good = (point, detail) => strengths.push({ point, detail });
  // Each fix is scored again on its own, so the page can say what it is worth.
  const after = { ...facts };
  const fix = (point, detail, action, change) => {
    Object.assign(after, change(after));
    weaknesses.push({ point, detail, fix: action, gain: score({ ...facts, ...change(facts) }).overall - overall });
  };

  if (figures >= 3) good("Results with numbers", `${figures} figures show the size of what you did.`);
  else fix("Few numbers", `Only ${figures} measured result${figures === 1 ? "" : "s"} found.`, "Add a number to your best three points: people reached, time saved, marks gained.", (f) => ({ figures: f.figures + 3 }));
  if (verbs >= 5) good("Clear action words", `${verbs} different action words describe your work.`);
  else fix("Quiet wording", "Few points start with a strong action.", "Start each point with what you did: built, led, analysed, taught.", (f) => ({ verbs: Math.max(6, f.verbs) }));
  if (skills.length >= 4) good("Skills are easy to find", `${skills.length} named skills were found.`);
  else fix("Skills are thin", "Few tools or methods are named.", "Name the tools and methods you used beside each project.", (f) => ({ skills: f.skills + 4 }));
  if (!hasLink) fix("No links", "No GitHub, LinkedIn or portfolio link was found.", "Add one link a reviewer can open.", () => ({ hasLink: true }));
  if (!lengthOk) fix("Length", `The resume has about ${words} words.`, words < 250 ? "Add detail to your strongest work." : "Cut it to one or two pages.", () => ({ lengthOk: true }));
  for (const name of ["Education", "Experience", "Projects"]) {
    if (!found.includes(name)) fix(`No ${name.toLowerCase()} section`, "A reviewer scans for this heading first.", `Add a clear "${name}" heading.`, (f) => ({ found: [...f.found, name] }));
  }
  if (!facts.marks) fix("No marks", "Your grade is not shown.", "Write your CGPA or percentage beside your degree.", () => ({ marks: true }));

  weaknesses.sort((a, b) => b.gain - a.gain);

  return {
    source: "rules",
    overallScore: overall,
    possibleScore: score(after).overall,
    academicScore: academic,
    skillsScore: skillScore,
    experienceScore: experience,
    presentationScore: presentation,
    summary: `${overall >= 75 ? "A strong base" : overall >= 50 ? "A workable base with clear gaps" : "This needs work before you apply"}. ${weaknesses.length ? `Start with: ${weaknesses[0].point.toLowerCase()}.` : "No common gaps were found."}`,
    strengths,
    weaknesses,
    skillsFound: skills,
    sections: Object.keys(SECTIONS).map((name) => ({ name, found: found.includes(name) })),
    extracted: {},
  };
}

module.exports = { reviewResume };
