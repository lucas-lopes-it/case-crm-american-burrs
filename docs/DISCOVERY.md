# Discovery

How the problem was found and framed, before anything was built.

## Where it started

American Burrs manufactures dental burs. It sells through dental distributors and builds academic
kits with the professor of each dentistry course. I joined to lead the digital transformation of
the operation, with one thesis: scale the business through product architecture, not headcount.

## Lean Inception across four areas

The discovery was a Lean Inception with sales, tax, finance and production, with the field team at
the table. Its as-is mapping covered 14 functions of the operation, and the pains became a roadmap
ranked by business impact.

Three things came out of it for the commercial side.

**The decision maker is the professor, not the school.** They build the bur kit for the class every
academic term. The brand's strategy was to win the dentist from university onward, and the
professor is the account that carries it.

**Retention has a clock.** An account that is quiet inside the current term is fine. An account
that is quiet when the next kit is about to close is a sale being lost.

**The information already existed and cost attention to use.** The ERP had a customer dashboard
that classified every account by color from the days since the last purchase, with revenue, order
count, purchase cycle and year over year next to it. Nobody opened it. Reps were filling in a CRM
by hand and checking accounts in the ERP while on the road.

## The commercial stack as it was

| | What the company had | What that cost |
|---|---|---|
| CRM | One pipeline for everything, academic and direct sales together | The academic cycle could not be seen or managed |
| Sales force tool | A separate licensed tool for field orders | A second license, and data typed twice |
| Integration | None. No field linked a CRM record to the ERP partner | The CRM and the ERP disagreed about who the customer was |
| Products and kits | Handled inside the CRM | A copy of the catalog that could not stay right |

The company paid for two licenses, and the data they stored arrived incomplete.

## The reframing

The obvious reading was adoption: train the reps, enforce the CRM, build a better dashboard. The
reading that held was different. The rep did not need more information. They needed less to read
before acting, in the place where they already worked.

That turned into the riskiest hypothesis of the product: **reps act if the account arrives already
read**. Everything else depended on it, so it was the first thing tested
([P5](DECISIONS.md#p5-validate-on-an-existing-platform-before-building)).

## Choosing the CRM for the MVP

The MVP needed a CRM to run on. The comparison between staying on the previous one and moving to
another was made on what the product needed, not on feature lists.

| Criterion | Previous CRM | CRM chosen for the MVP |
|---|---|---|
| Pipelines | One, with no clear separation | Two: academic and direct sales |
| Course discipline | No standard field | A field of the opportunity, used for segmentation |
| API for the orchestrator | Not evaluated | Token-based API, usable from n8n |
| Product management | Inside the CRM | Out of the CRM, in a dedicated kit application |
| Link to the ERP | No field for it | ERP ID on companies and people |
| Interface | Reps avoided filling it in | More intuitive for the sales team |

The decision and its cost are in
[P7](DECISIONS.md#p7-two-pipelines-the-academic-sale-is-not-a-direct-sale).

## The larger ambition

Raised with the CEO during discovery: with the next term's demand visible one cycle earlier,
purchasing, production and finance plan better, because raw material comes from abroad with a long
lead time. Retention was the mechanism and predictability was the prize. That guided the product.
It is not a measured result.

## Beyond this product

The same program produced a proof of concept with retrieval and an LLM for back-office operations,
executive dashboards in place of manual reports, and the delivery backlog for the areas. They are
outside the scope of this repository.
