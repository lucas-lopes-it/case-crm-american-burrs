# The MVP

What went live first, on a market CRM, to test whether reps act on an account that arrives already
read. The implementation was documented in January 2026 and this page follows that document.

## The pieces

| Piece | Role |
|---|---|
| ERP (Sankhya) | Source of truth: partners, products, stock, orders and invoicing |
| Orchestrator (n8n) | Sync in both directions, stage automation and data transformation |
| CRM (Agendor) | The rep's front end: companies, people, opportunities and the two pipelines |
| Kit application (low-code) | Kit building and validation, with the product catalog read from the ERP |

## Two pipelines

The academic pipeline is the product. The direct sales pipeline kept the CRM's standard setup and
had low priority.

## The academic pipeline, stage by stage

| # | Stage | Where it happens | What happens | What moves it forward |
|---|---|---|---|---|
| 1 | Contact or visit | CRM | First contact with the school. The rep records whether a visit was scheduled. The company and the person are created in the CRM and synced with the ERP | The rep |
| 2 | Kit building | Kit application | The orchestrator sees the stage change, opens the kit in the app with the opportunity data, and the rep builds the kit for the discipline | The app tells the orchestrator the kit is ready |
| 3 | Kit validation | Kit application | A manager reviews the kit and approves or rejects it. A rejected kit goes back to stage 2 | The manager's approval |
| 4 | In registration | CRM | The approved kit waits to be registered in the ERP | The orchestrator |
| 5 | Kit registered | ERP | The orchestrator creates the order in the ERP with the kit's products and marks the opportunity as won in the CRM | End of the cycle |

Two people decide along the way, the rep and the manager. The orchestrator only carries the
opportunity from one system to the next.

## Who owns each piece of data

The rule behind the model: each field has one owner, and the sync direction follows it.

| Data | Owner | Sync |
|---|---|---|
| Company and person registration (name, document, address, contacts) | ERP | Both directions, with the ERP protected by the gatekeeper ([A13](DECISIONS.md#a13-the-gatekeeper-the-crm-never-overwrites-the-erp)) |
| Portfolio owner | ERP salesperson | ERP to CRM, matched by email ([A12](DECISIONS.md#a12-portfolio-owner-matched-by-email-with-a-default-owner)) |
| Tax and region codes | ERP | ERP to CRM only |
| Category, sector and origin of the lead | CRM | CRM only |
| Opportunity: discipline, visit, modality, average class size, professor | CRM | CRM only |
| Opportunity value | Kit application | Calculated from the kit, written to the ERP order |
| Products, price and stock | ERP | ERP to the kit application. Never to the CRM ([P8](DECISIONS.md#p8-kit-building-leaves-the-crm)) |
| Order and its items | ERP | Created by the orchestrator when the kit is registered |
| Link between records | Both | ERP ID on the CRM record, CRM ID on the ERP partner |

## Where the AI came in

The traffic light and its figures were synced into the CRM account. When an account turned red or
black, the workflow read the account's history from the ERP and an LLM (Claude, through its API)
wrote four things: the account situation, the next action, a WhatsApp message and an email. The
rep reviewed and sent in one click. Nothing went out without a person reading it
([P3](DECISIONS.md#p3-the-ai-drafts-the-rep-decides)).

The build itself was AI assisted: the integrations and the workflows were written with coding
assistants, from scratch, instead of buying ready-made connectors.

## What the MVP validated

- Reps acted on the account that arrived read. That was the hypothesis.
- The CRM license could go. Commercial tool costs fell by over 60% at this stage.
- A CRM and a sales force tool of our own were viable in low-code. That became the next phase: I
  defined the requirements, the flows and the architecture, and IT built it in house. With it the
  second license went too, and the reduction reached 80%.

## Rollout and adoption

- **Built with the people who use it.** The field team was in the Lean Inception, and the pains
  that became backlog were theirs: filling in the CRM by hand, repetitive funnel steps, and
  analyzing accounts in the ERP while on the road.
- **Day-to-day use.** The sales executives received the account already read, reviewed the message
  and sent it in one click, by WhatsApp or email.
- **From the academic kit to all sales.** The academic kit was the beachhead. Once validated, the
  same product took over all of the company's sales on our own application, which is what allowed
  the sales force license to be dropped. The order is transactional: it enters the ERP and flows
  through invoicing, purchasing, production and shipping.

Usage numbers stayed in the company's environment and are not in this repository.
