# Product backlog

The backlog by epic, from the foundation to what depends on it. Each epic serves one bet of the
[strategy](strategy.md) and moves one metric.

Each story has acceptance criteria in Given, When, Then form. Where this repository has code, the
criterion points to the test that covers it.

## Why this order

| Epic | Bet it serves | Metric it moves | Why it sits here |
|---|---|---|---|
| 1. One customer in the ERP and the CRM | 1 | Manual data entry | Nothing else works if the two systems disagree about who the customer is |
| 2. Traffic light in the rep's routine | 1 | Time to first contact | It is the signal the whole product acts on |
| 3. Academic pipeline | 2 | Courses followed from contact to registered kit | It makes the academic cycle visible |
| 4. Kit with a rule and a place | 2 | Kits rejected at registration | It depends on the pipeline stage that opens it |
| 5. Account read, message ready | 1 | Briefings sent without edits | It needs the traffic light and the synced account |
| 6. Own CRM and sales force tool | 3 and 4 | Commercial tool costs | Only worth building after the flow was proven on a market CRM |

| Status | Meaning |
|---|---|
| Delivered | Went live at American Burrs and was used by the sales team |
| Rebuilt | The rule exists here as tested code or SQL, with fictional data |

## Epic 1. One customer, the same in the ERP and in the CRM

**Problem:** the CRM and the ERP disagreed about who the customer was, and nothing linked the two.
**Status:** Delivered. Rebuilt in `src/domain/sincronizacao.ts` and `n8n/`.

### 1.1 The CRM follows the ERP
As a sales rep, I want registration changes made in the ERP to show up in the CRM, so that I never
call an old phone number.

- Given a partner changed in the ERP in the last 30 minutes, when the job runs, then the CRM record
  is created or updated by document. (`tests/n8n-workflows.test.ts`)
- Given a partner with no document, when the job runs, then it is skipped and the queue goes on.
  (`tests/sincronizacao.test.ts`)

### 1.2 The account lands in the right portfolio
As a sales rep, I want my ERP customers to appear as mine in the CRM, with nobody assigning them
by hand.

- Given a partner whose ERP salesperson has the same email as a CRM user, when it syncs, then that
  user owns the account.
- Given no matching user, when it syncs, then the account goes to the default owner and is not lost.

### 1.3 The CRM never damages the ERP
As the finance team, I want a customer created in the CRM to reach the ERP without duplicating or
overwriting what is already there.

- Given a document that already exists in the ERP, when the CRM sends it, then only the link
  between the records is written and no registration field changes.
- Given a document that does not exist, when the CRM sends it, then the partner is created.

## Epic 2. The traffic light enters the rep's routine

**Problem:** the ERP classified every customer by color and nobody checked it.
**Status:** Delivered. Rebuilt in `sql/02_farol_rfm.sql` and `src/domain/farol.ts`.

### 2.1 Customer health on the account
As a sales rep, I want to see the color, the days without purchase, the purchase cycle and the
revenue on the CRM account, so that I don't open the ERP.

- Given a customer with 61 to 90 days since the last purchase, when the view is read, then the
  account is red. (`tests/sql-farol.test.ts`)
- Given a purchase made today, when the view is read, then it counts as day 1 and the account is
  green. Given no purchase at all, then days are 0 and the account is purple.
- Given the same days, when the rule runs in SQL and in TypeScript, then both give the same color.

## Epic 3. The academic pipeline

**Problem:** the academic sale ran inside a single pipeline with direct sales and could not be
managed.
**Status:** Delivered. The stages are documented in [docs/MVP.md](../MVP.md).

### 3.1 Five stages, each with an owner
As sales leadership, I want to follow each course from first contact to registered kit, without a
manual report.

- Given an opportunity, when it moves forward, then it goes through contact or visit, kit building,
  kit validation, in registration and kit registered.
- Given a kit rejected by the manager, when the rejection is recorded, then the opportunity goes
  back to kit building.
- Given a kit registered, when the order is created in the ERP, then the opportunity is marked as
  won in the CRM.

## Epic 4. The kit has a rule and a place

**Problem:** kits were built inside the CRM, from a copy of the catalog.
**Status:** Delivered. The composition rule is rebuilt in `src/domain/kit.ts`.

### 4.1 Kit building per class
As a sales rep, I want to build the kit with the professor and know on the spot whether it can be
registered.

- Given price and stock, when the kit is built, then both come from the ERP, with no typing.
- Given a kit that breaks a composition rule (minimum units per student, bur types, stock for the
  whole class, cost ceiling), when it is validated, then it is rejected with the reason.
  (`tests/kit.test.ts`)

## Epic 5. The account arrives read, with the message ready

**Problem:** the rep had no time to interpret the history before talking to the professor.
**Status:** Delivered. Rebuilt in `src/domain/briefing/`.

### 5.1 Briefing on red and on black
As a sales rep, I want to receive the account situation, the next action, the WhatsApp message and
the email, so that I only review and send.

- Given an account that just turned red or black, when the workflow runs, then the briefing is
  generated for it.
- Given the ERP history, when the text is generated, then every number cited exists in that
  history. (`tests/rubrica.test.ts`)
- Given that the rep cannot give discounts, when the text is generated, then it promises none.
  (`tests/briefing-schema.test.ts`)
- Given a model failure, when the retries run out, then the rep receives a template with the ERP
  data and the failure is logged. (`tests/briefing-fallback.test.ts`)

### 5.2 Review and one-click send
As a sales rep, I want nothing to go out in my name without me reading it.

- Given a briefing, when the rep approves it, then it is sent by WhatsApp or email and logged as an
  activity in the CRM.

## Epic 6. Our own CRM and sales force tool

**Problem:** two paid licenses for a flow that had already been proven.
**Status:** Delivered. Built in house by IT in low-code, from the requirements, flows and
architecture defined in the MVP. The interface is not rebuilt here.

- Given the pipeline, the kit flow and the integrations validated on the market CRM, when the own
  application replaced it, then the rules and the integrations stayed the same.
- Given the own application covering field orders, when it took over all sales, then the sales
  force license was dropped.

## Off the backlog, on purpose

Automatic sending, discounts or commercial terms generated by the AI, a predictive churn score and
screens inside the ERP. The reasons are in the
[README](../../README.md#what-was-left-out-on-purpose).

## What comes next

Experiments with models, evals and new features run in the [lab](../../lab/README.md), apart from
the delivered product.
