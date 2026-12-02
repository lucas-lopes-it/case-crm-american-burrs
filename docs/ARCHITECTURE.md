# Architecture

How data leaves the ERP, goes through the rules and reaches the rep, with each layer replaceable.

```mermaid
flowchart LR
  subgraph ERP["ERP: source of truth"]
    V["Customer view<br/>traffic light and RFM"]
    P["Partners, products,<br/>stock, orders"]
  end
  subgraph N8N["Orchestrator (n8n)"]
    S1["ERP to CRM<br/>every 15 min, only what changed"]
    S2["CRM to ERP<br/>webhook, with the gatekeeper"]
    S3["Stage automation<br/>and briefing trigger"]
  end
  subgraph RULES["Rules (tested code)"]
    R1["Traffic light"]
    R2["Sync rules"]
    R3["Kit rule"]
    R4["Briefing guardrails"]
  end
  subgraph UI["Interface (replaceable)"]
    CRM["CRM: pipelines<br/>and account"]
    KIT["Kit application"]
  end
  LLM["LLM: drafts the briefing"]
  REP["Rep reviews<br/>and sends"]
  V --> S1 --> CRM
  P --> S1
  CRM --> S2 --> P
  CRM --> S3 --> KIT
  S3 --> LLM --> CRM --> REP
  R1 -.-> V
  R2 -.-> S1
  R2 -.-> S2
  R3 -.-> KIT
  R4 -.-> LLM
```

## 1. The source: one customer view

The traffic light comes from one query over invoiced orders, rebuilt in
[`sql/02_farol_rfm.sql`](../sql/02_farol_rfm.sql).

| Field | What it answers |
|---|---|
| Days since last purchase | Recency. It drives the color |
| Last purchase date and value | What the rep cites when they call |
| Revenue and orders in the last 12 months, and in the 12 before | Value and frequency, year over year |
| Purchase cycle | How often this account normally buys |
| Year to date and previous year | Whether the account is growing |
| Traffic light | Green and yellow: current term. Red: anticipate. Black: win back. Purple: inactive or lead |

One detail of the rule matters and is easy to get wrong: days are counted as the reference date
minus the last purchase date plus one. A purchase made today is day 1, and 0 means the partner never
bought. A test runs the SQL on an embedded Postgres and checks it against the TypeScript rule, bands
and edges included ([A5](DECISIONS.md#a5-traffic-light-rule-duplicated-in-sql-and-typescript)).

## 2. The orchestration: two flows that close the loop

| Flow | Trigger | Job |
|---|---|---|
| ERP to CRM | Every 15 minutes | Keep the CRM equal to the ERP and put each account in the right rep's portfolio |
| CRM to ERP | Webhook, when a company is created or edited | Create in the ERP what was born in the CRM, without ever damaging what the ERP already has |

Both are in [`n8n/`](../n8n/README.md), sanitized. Three decisions shape them.

**Only what changed, with an overlap**
([A11](DECISIONS.md#a11-delta-sync-with-an-overlap-window-and-upsert)). The job looks 30 minutes
back and runs every 15. A late run loses nothing, and the upsert makes the repeated record harmless.

**Syncing data is not distributing the portfolio**
([A12](DECISIONS.md#a12-portfolio-owner-matched-by-email-with-a-default-owner)). The first version
copied the salesperson code into a field, and no rep saw the account. The version that went live
matches the ERP salesperson to the CRM user by email and falls back to a default owner.

**The gatekeeper**
([A13](DECISIONS.md#a13-the-gatekeeper-the-crm-never-overwrites-the-erp)). Before writing to the
ERP, the flow asks whether the document already exists there. If it does, it only links the two
records. The first version created the partner on every event. I questioned it for
one reason: the ERP is the heart of the operation, and a sales tool cannot be allowed to overwrite
it.

## 3. The rules: in code, outside the orchestrator and the interface

| Rule | Where | Tests |
|---|---|---|
| Traffic light bands | `src/domain/farol.ts`, `sql/02_farol_rfm.sql` | `tests/farol.test.ts`, `tests/sql-farol.test.ts` |
| Document, route, owner, delta window, gatekeeper | `src/domain/sincronizacao.ts` | `tests/sincronizacao.test.ts` |
| Kit composition | `src/domain/kit.ts` | `tests/kit.test.ts` |
| Briefing format, limits and no discount promise | `src/domain/briefing/` | `tests/briefing-*.test.ts`, `tests/rubrica.test.ts` |

The orchestrator schedules and carries. The interface shows. Neither one holds a rule
([A1](DECISIONS.md#a1-n8n-as-orchestrator-business-rules-in-our-own-code)). That separation is what
allowed the interface to change during the project, from a market CRM to our own application,
without rewriting the traffic light, the sync or the kit rule.

## 4. The interface: replaceable on purpose

The MVP ran on a market CRM plus a kit application. The next phase replaced the CRM and the sales
force tool with our own low-code application. The ERP stayed the source of truth through both.

## 5. The AI: inside the flow, behind the rules

The LLM drafts and never decides or sends. It receives only the account data that came from the
ERP, it cannot promise a discount because the rep cannot either, and its output is validated before
it reaches the CRM. If the model fails, the rep receives a template built from the ERP data
([A6](DECISIONS.md#a6-briefing-retry-and-fallback)).

Price and stock never go through the model. The kit is calculated by a deterministic rule that
reads the ERP.
