import { $, $$, failed, on, pager, draw, html, loading, run } from "./core.js";

/** Keeps a filter form, the address bar and a list in step, so Back and shared links work. */
export function filterList({ load, defaults = {} }) {
  const form = $("#filters");
  let timer;
  let turn = 0;
  const read = () => {
    const values = Object.fromEntries([...new FormData(form)].filter(([k, v]) => v && v !== defaults[k]));
    return values;
  };
  const restore = () => {
    const params = new URLSearchParams(location.search);
    for (const el of $$("[name]", form)) {
      const value = params.get(el.name);
      if (el.type === "checkbox") el.checked = value === el.value;
      else el.value = value ?? defaults[el.name] ?? "";
    }
    return Number(params.get("page")) || 1;
  };
  async function refresh(page = 1, push = true) {
    const mine = (turn += 1);
    const values = read();
    if (page > 1) values.page = page;
    if (push) history.pushState(null, "", `${location.pathname}?${new URLSearchParams(values)}`);
    loading($("#list"), 5);
    try {
      const result = await load(new URLSearchParams({ ...defaults, ...values, page }));
      if (mine !== turn) return;
      $("#count").textContent = result.count;
      draw($("#list"), result.rows);
      draw($("#pages"), html`${pager(result.page || 1, result.pages || 1)}`);
    } catch (err) {
      if (mine === turn) failed($("#list"), err);
    }
  }
  form.addEventListener("input", (e) => {
    clearTimeout(timer);
    timer = setTimeout(() => refresh(), e.target.type === "search" ? 300 : 0);
  });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    refresh();
  });
  on("click", "[data-page]", (el) => run(el, async () => {
    await refresh(Number(el.dataset.page));
    scrollTo(0, 0);
  }), $("#pages"));
  addEventListener("popstate", () => refresh(restore(), false));
  refresh(restore(), false);
}
