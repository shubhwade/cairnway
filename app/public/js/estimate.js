import { html, lakh, percent } from "./core.js";

const signed = (n) => `${n > 0 ? "+" : ""}${Math.round(n * 100)}`;

/** One admit estimate: where it lands, each step that led there, and the money check. */
export const estimateView = (p) => html`
  <div class="scale" style="--n:${Math.round(p.probability * 100)}">
    <div class="pin">About ${percent(p.probability)}</div>
    <div class="zones" aria-hidden="true"><span style="flex:20"></span><span style="flex:20"></span><span style="flex:30"></span><span style="flex:30"></span></div>
    <div class="names" aria-hidden="true"><span style="flex:20">Dream</span><span style="flex:20">Reach</span><span style="flex:30">Moderate</span><span style="flex:30">Safety</span></div>
  </div>
  <p><b>${p.category}.</b> ${p.narrative}</p>
  ${p.writtenBy !== "rules" ? html`<p class="quiet">Advice written by ${p.writtenBy}. The number comes from fixed rules, never from AI.</p>` : ""}
  <h3 style="margin-top:26px">How we got there</h3>
  <div class="scroll"><table class="steps"><tbody>
    <tr><td>Starting point</td><td class="num">${Math.round(p.start.value * 100)}</td><td>${p.start.detail}</td></tr>
    ${p.steps.map((s) => html`<tr><td>${s.factor}</td><td class="num">${signed(s.change)}</td><td>${s.detail}</td></tr>`)}
    ${p.outcomes.weight ? html`<tr><td>Reported outcomes</td><td class="num">${Math.round(p.outcomes.weight * 100)}% weight</td><td>${p.outcomes.count} students with a similar GPA reported a result.</td></tr>` : ""}
  </tbody></table></div>
  <h3 style="margin-top:26px">What to do next</h3>
  <ul class="prose">${p.actions.map((a) => html`<li>${a}</li>`)}</ul>
  ${p.funding ? html`<h3 style="margin-top:26px">Can you fund it?</h3><p><b>${p.funding.verdict}.</b> Two years would cost about ${lakh(p.funding.total)}. Your savings and largest loan cover ${p.funding.covered}%${p.funding.loanNeeded ? html`, and you would borrow about ${lakh(p.funding.loanNeeded)}` : ""}. <a href="/finance">Plan the loan</a></p>` : ""}
  <p class="quiet" style="margin-top:18px">A planning aid with ${p.confidence} confidence, not a promise. <a href="/sources#estimate">How the estimate works</a></p>`;
