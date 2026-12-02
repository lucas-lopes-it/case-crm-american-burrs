# Customer Loyalty and Retention: Traffic Light + Kit CRM

![The traffic light nobody checked: product case on customer loyalty and retention](docs/img/capa.png)

> **Portfolio reconstruction.** The original system ran in production at American Burrs (dental
> burs manufacturer that sells through dental distributors and builds academic kits with
> professors). This repository **contains no code, data, credentials or customer information** from
> the real environment. Customers, products, orders, phone numbers and emails are fictional. The ERP
> (Sankhya on Oracle) is simulated.

The ERP already knew which customers were cooling down, and nobody used that information. This
product put that signal into the sales rep's routine: the account arrives already read, with the
next action and the message drafted by an LLM, on the day the customer starts to cool down. The rep
reviews and sends.

My role: Product Manager and AI Product Builder. I owned the product from the pain to rollout and
adoption: discovery, strategy, backlog, the MVP and its integrations, and the requirements and
architecture of the application that replaced it.

![Customer traffic light with the briefing generated for an account in the red](docs/img/farol.png)

## Outcome

- **80% reduction in commercial tool costs at full rollout**, after over 60% at the MVP stage. The
  CRM license was dropped first, and the sales force tool, the more expensive of the two, went
  when our own application took over.
- **Adopted by the sales executives, and used day to day.** The product started in a Lean
  Inception across four business areas, with the field team at the table, and was built around
  that team's own pains.
- **The traffic light started to drive the rep's routine**, after years sitting in the ERP with
  nobody checking it.
- **Manual data entry ended.** Customers, kits and orders flow between the CRM and the ERP.

## Start with the decisions

You can review this case without reading code. Each row is one decision, what to inspect in it,
and where the evidence is.

| Decision | Judgment to inspect | Evidence |
|---|---|---|
| Treat it as an attention problem, not an adoption problem | Was the problem framed right before anything was built? | [Discovery](docs/DISCOVERY.md), [P1](docs/DECISIONS.md#p1-bring-the-data-to-the-rep-instead-of-improving-the-dashboard) |
| Validate on a market CRM before building our own | What was the riskiest hypothesis, and what did testing it cost? | [MVP](docs/MVP.md), [P5](docs/DECISIONS.md#p5-validate-on-an-existing-platform-before-building) |
| Run the academic sale in its own pipeline | Is the product shaped by the buyer's cycle or by the tool? | [P7](docs/DECISIONS.md#p7-two-pipelines-the-academic-sale-is-not-a-direct-sale) |
| Take kit building out of the CRM | Where should each piece of data live? | [P8](docs/DECISIONS.md#p8-kit-building-leaves-the-crm), [data ownership](docs/MVP.md#who-owns-each-piece-of-data) |
| Never let the CRM overwrite the ERP | What protects the source of truth when two systems sync? | [A13](docs/DECISIONS.md#a13-the-gatekeeper-the-crm-never-overwrites-the-erp), [`n8n/`](n8n/README.md) |
| The AI drafts, the rep decides | How much autonomy does the AI get, and why not more? | [P3](docs/DECISIONS.md#p3-the-ai-drafts-the-rep-decides), [P4](docs/DECISIONS.md#p4-business-rules-become-product-rules) |
| Keep the rules out of the orchestrator and the interface | What made it cheap to change interface halfway through? | [Architecture](docs/ARCHITECTURE.md), [A1](docs/DECISIONS.md#a1-n8n-as-orchestrator-business-rules-in-our-own-code) |

## The product cycle

| Stage | What happened | Where |
|---|---|---|
| Pain | Two licensed tools, one pipeline for everything, a customer dashboard nobody opened | [Discovery](docs/DISCOVERY.md) |
| Discovery | Lean Inception across four areas, 14 functions mapped. The professor decides, the academic term is the clock | [Discovery](docs/DISCOVERY.md) |
| Vision and strategy | Where to play, how to win, five bets in order and how each is measured | [Vision](docs/vision/vision.md), [Strategy](docs/product/strategy.md) |
| MVP | Academic pipeline on a market CRM, kit application, ERP and CRM synced in both directions, briefing drafted by an LLM | [MVP](docs/MVP.md) |
| Architecture | ERP as source of truth, orchestrator that only carries, rules in code, replaceable interface | [Architecture](docs/ARCHITECTURE.md) |
| Roadmap and backlog | Roadmap by outcome: delivered, next and later. Backlog with each epic tied to a bet and a metric | [Roadmap](docs/product/roadmap.md), [Backlog](docs/product/backlog.md) |
| Rollout and adoption | From the academic kit to all sales, on our own application | [Rollout](docs/MVP.md#rollout-and-adoption) |
| What comes next | Models, evals and new features, tested apart from the product | [Lab](lab/README.md) |

## What was left out, on purpose

- **Automatic sending.** The AI sends nothing on its own. The speed gain didn't outweigh the risk
  of a wrong message reaching a professor.
- **Discounts or commercial terms.** Pricing ran through approval tiers and case by case review, a
  negotiation rather than a rule, so the product kept price out and retention came from timing.
- **Predictive churn score.** The days-since-last-purchase rule was already understood and accepted
  by sales. Replacing it with an opaque model would have cost the trust the traffic light needed to
  earn.
- **Screens inside the ERP.** The rep's experience would stay trapped in the ERP, which was the
  problem in the first place.

## What this repository shows, and what it does not

| It shows | It does not show |
|---|---|
| A product that ran in production, with the cost result measured there | Usage numbers. They stayed in the company's environment |
| The customer view rebuilt in SQL and tested against the same rule in code | The production code. Nothing here was copied from it |
| The integration rules as tested code, and the two workflows sanitized | The workflows running. They were not imported into a live n8n here |
| The briefing rules, with retry, fallback and an automated rubric | Briefing quality on a real model. The published runs use test clients |
| Every decision with its alternatives and accepted cost | Repurchase in the following term, the north star. It was defined and not instrumented |
| The requirements and architecture of the application that replaced the MVP | That application itself. IT built it, and it is not rebuilt here |

## See it

A clickable version of the product, with fictional data, is in
[docs/demo/funil.html](docs/demo/funil.html): download the file and open it in a browser. The demo
and the screenshots keep the original Portuguese interface used by the Brazilian sales team.

| Kit validation per class | How the pieces connect |
|---|---|
| ![Kit rejected for minimum units and missing stock](docs/img/kits.png) | ![Architecture with ERP, CRM, kit app, AI and delivery channels](docs/img/arq.png) |

![5-stage academic pipeline, from first contact to registered kit](docs/img/funil.png)

## How to run

Requires Node 22 or later. No command below needs an API key.

```bash
npm install
npm test                 # 125 tests: traffic light in code and in SQL, sync rules, workflows, kit, briefing, lab
npm run eval -- --mock   # briefing eval over 20 accounts with a client that follows the rules
```

```
sql/          simulated ERP schema and the customer view with RFM
n8n/          the two integration workflows, sanitized
src/domain/   traffic light, sync rules, kit, briefing
tests/        tests for all of the above, including SQL on an embedded Postgres
docs/         discovery, MVP, architecture, decisions, PRD, backlog, roadmap, vision
lab/          experiments on top of the delivered product
```

Code identifiers and the generated text stay in Portuguese, because the product serves a Brazilian
sales team and Brazilian customers. The [glossary](docs/vision/glossary.md) maps each term.

Built with a coding agent. Every deviation from the approved plan is recorded in
[docs/AGENT_LOG.md](docs/AGENT_LOG.md), with the rule that applied from then on.

## Documentation

- [docs/CASE.md](docs/CASE.md): the product story, in first person
- [docs/DISCOVERY.md](docs/DISCOVERY.md): how the problem was found and framed
- [docs/MVP.md](docs/MVP.md): what went live first, stage by stage
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): source, orchestration, rules, interface and AI
- [docs/DECISIONS.md](docs/DECISIONS.md): product and architecture decisions, with alternatives and accepted cost
- [docs/product/strategy.md](docs/product/strategy.md), [docs/product/roadmap.md](docs/product/roadmap.md), [docs/product/backlog.md](docs/product/backlog.md), [docs/PRD.md](docs/PRD.md)
- [docs/vision/](docs/vision/vision.md): vision, manifesto, principles and glossary
- [docs/sprints/](docs/sprints/README.md): review, retrospective and learning for each sprint
- [lab/](lab/README.md): experiments with models, evals and new features

## Contributing and license

You don't need to write code to contribute. See [how to contribute](docs/contributing/contributing.md),
the [Code of Conduct](CODE_OF_CONDUCT.md) and the [Security Policy](SECURITY.md).
[MIT](LICENSE).
