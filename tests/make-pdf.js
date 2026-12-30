/** Writes a small, valid one-page PDF with the given lines of text. */
function makePdf(lines) {
  const safe = (t) => t.replace(/[\\()]/g, "\\$&");
  const stream = `BT /F1 10 Tf 40 780 Td 14 TL ${lines.map((l) => `(${safe(l)}) Tj T*`).join(" ")} ET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let body = "%PDF-1.4\n";
  const offsets = objects.map((o, i) => {
    const at = body.length;
    body += `${i + 1} 0 obj\n${o}\nendobj\n`;
    return at;
  });
  const xref = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(body, "latin1");
}

const SAMPLE_RESUME = [
  "Asha Example   asha@example.com   github.com/asha-example",
  "Education: B.Tech Computer Science, Example Institute, CGPA 8.6/10, 2026",
  "Experience: Built a timetable tool in Python used by 1200 students. Reduced report time by 40%.",
  "Led a team of four. Designed SQL dashboards for 3 departments. Improved test coverage to 85%.",
  "Projects: Developed a crop price model with Machine Learning. Published the code with Docker.",
  "Skills: Python, SQL, React, Docker, Git, Statistics. Awards: Dean's list, two years.",
];

module.exports = { makePdf, SAMPLE_RESUME };
