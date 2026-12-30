# Methodology

Every number Cairnway works out comes from a short, fixed formula. The same input always gives the same answer. The code for each part is linked, and the tests check the examples on this page.

## Admit estimate

Code: [`app/lib/admitEstimate.js`](../app/lib/admitEstimate.js)

This is a planning aid. It is **not** a model trained on admission decisions, because no public dataset of graduate decisions exists. The weights are our judgement.

1. **Start** at `0.20 + 0.50 × undergraduate admission rate`. If no rate is published, start at 0.45. The undergraduate rate is only a stand-in for how selective a university is.
2. **Add or remove** for each part of the profile:

| Part | Change | Limits |
| --- | --- | --- |
| GPA, on a 4-point scale | `(GPA − 3.2) × 0.20` | −0.15 to +0.15, or −0.05 if missing |
| GRE | `(total − 315) ÷ 100` | −0.10 to +0.10 |
| GMAT, if there is no GRE | `(total − 600) ÷ 500` | −0.10 to +0.10 |
| English | +0.02 at IELTS 6.5, TOEFL 80 or Duolingo 110, otherwise −0.07 | 0 if missing |
| Work, from 6 months | `months ÷ 600` | +0.01 to +0.06 |
| Research papers | 0.03 each | up to +0.08 |
| Projects | 0.01 each | up to +0.04 |
| Resume review | `(score − 65) ÷ 500` | −0.04 to +0.05 |

3. **Very selective universities.** If the undergraduate rate is below 25%, the estimate cannot pass `0.15 + 2 × rate`. Such universities refuse many strong applicants.
4. **Keep** the result between 0.05 and 0.90.
5. **Blend in reported outcomes** once five students with a GPA within 0.3 of yours have reported an admit or a reject. Their admit rate gets a weight of `n ÷ (n + 20)`, at most one half.

Above 70% is called Safety, from 40% Moderate, from 20% Reach, and below that Dream.

**Example.** GPA 8.6 of 10 (3.44 of 4), GRE 322, IELTS 7.5, 24 months of work, 3 projects, at a university that admits half its undergraduates: 0.45 + 0.048 + 0.07 + 0.02 + 0.04 + 0.03 = **0.658**, Moderate.

If the site has an AI key, AI writes the advice beside the number. It never sets the number. It receives scores and course names, not your name or email.

### What it cannot see

Statements, references, the fit between your work and a department, how many places a course has, and rules particular to one programme. Two people with the same scores can get different answers from the same university.

## Funding check

The check assumes two years at the course's yearly cost. It adds your savings and the largest loan you would take, and shows the share they cover.

## Loan cost

Code: [`app/lib/loans.js`](../app/lib/loans.js) on the server and [`app/public/js/loan-math.js`](../app/public/js/loan-math.js) behind the sliders. A test keeps the two equal.

While you study, simple interest builds up: `I = P × r × g ÷ 12` for `g` months at a yearly rate `r`. It is then added to the loan. The monthly payment on the new amount `B` over `n` months, with `i = r ÷ 12`, is:

```text
payment = B × i × (1 + i)^n ÷ ((1 + i)^n − 1)
```

**Example.** ₹40 lakh at 10.5% with a 30-month wait gains ₹10.5 lakh of interest and becomes ₹50.5 lakh. Over 10 years that is **₹68,142 a month**.

Some lenders ask you to pay the interest while you study, or compound it. Your loan agreement decides.

## Profile score

Code: [`app/lib/profileScore.js`](../app/lib/profileScore.js)

| Part | Weight | From |
| --- | --- | --- |
| Academics | 24% | Degree marks 70%, 10th 15% and 12th 15%, over whichever you gave |
| Tests | 18% | GRE or GMAT 70%, English 30% |
| Finances | 18% | Savings, income, property and a CIBIL score of 720 or more |
| Research | 16% | Papers and projects |
| Work | 14% | Months, full marks at 40 |
| Activities | 10% | Projects, open source and awards |

It tracks your own progress. No university uses it.

## Resume check

Code: [`app/lib/resumeReview.js`](../app/lib/resumeReview.js)

Without AI, fixed rules look for the usual sections, named skills, action words, measured results, links and a sensible length. The overall score is the average of academics, skills, experience and presentation. With an AI key, the model's review replaces a field only when it has the right shape.

## Scholarship matches

Code: [`app/lib/scholarshipMatcher.js`](../app/lib/scholarshipMatcher.js)

An award is left out only when its listing rules out all your countries or your degree. The rest are ordered by points: 40 for a shared country, 30 for your degree, 10 if set up for Indian students, 5 if government funded, and 20 less if it is open only to one group. When a listing does not say, the page tells you to check.
