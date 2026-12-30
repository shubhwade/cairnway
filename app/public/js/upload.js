import { $, api, draw, html, run, toast } from "./core.js";

/** A drop area that sends one PDF for review, then calls back with the reply. */
export function uploadBox(el, done) {
  draw(el, html`<div class="drop"><h3>Add a resume</h3><p class="quiet">One PDF, up to 5 MB and 10 pages. Drop it here or choose it.</p><label class="btn ink small">Choose a PDF<input type="file" accept="application/pdf" hidden /></label><p role="status" class="quiet"></p></div>`);
  const drop = $(".drop", el), input = $("input", el), note = $("[role=status]", el);
  const send = (file) =>
    file &&
    run(input, async () => {
      if (file.size > 5 * 1024 * 1024) throw new Error("That file is larger than 5 MB. Export a smaller PDF.");
      note.textContent = `Reading ${file.name}. This can take up to a minute.`;
      try {
        const body = new FormData();
        body.append("file", file);
        const reply = await api("/api/resumes/upload", { method: "POST", body });
        note.textContent = "";
        if (reply.status === "failed") toast(reply.message, "bad");
        else toast("Your resume review is ready");
        await done(reply);
      } finally {
        input.value = "";
        if (note.textContent) note.textContent = "";
      }
    });
  input.addEventListener("change", () => send(input.files[0]));
  drop.addEventListener("dragover", (e) => {
    e.preventDefault();
    drop.classList.add("over");
  });
  drop.addEventListener("dragleave", () => drop.classList.remove("over"));
  drop.addEventListener("drop", (e) => {
    e.preventDefault();
    drop.classList.remove("over");
    send(e.dataTransfer.files[0]);
  });
}
