# Lab decisions

Decisions made in the lab, on top of the delivered product. They are kept apart from
[docs/DECISIONS.md](../docs/DECISIONS.md), which records the product as it was delivered and
rebuilt.

## L1. The agent decides whether to contact, by the business's contact rule

**Status:** new feature, added on top of the delivered product (experiment 001). The
7-day window is a starting value to be tuned.

**Choice:** before writing anything, the agent decides between contacting now, waiting or not
contacting. Opt-out in the CRM means no contact. A rep contact in the last 7 days means wait. Any
other case means contact now. The rule is given to the agent and also lives in code
(`lab/src/agente/politica.ts`), where it serves as fallback and as the eval's answer key.

**Why:** a recovery message to a professor the rep called two days ago, or to a contact who asked
not to receive commercial messages, costs more trust than the repurchase it might bring. Deciding
when not to talk is part of retention.

**Alternatives**
- Always draft and let the rep filter. Simpler, but pushes back to the rep the reading the product
  was supposed to remove.
- Let the model judge freely. More flexible, but turns a business rule into an opinion that changes
  with the prompt.

**Accepted cost:** the agent's room is smaller. Its value is investigating the account and writing
for the right moment, not inventing the contact policy.

## L2. The trigger is the change of color, not a request

**Status:** the trigger on the color change comes from the delivered product. The queue ranked by
revenue is new, added here.

**Choice:** nobody asks the agent to look at an account. The daily traffic light snapshot is
compared with the previous one, and every account that just turned red (anticipate) or black (win
back) enters the queue, ranked by revenue over the last 12 months (the M of RFM).

**Why:** the original problem was attention. A tool that waits for the rep to ask repeats the
dashboard that nobody opened.

**Accepted cost:** the queue can bring more accounts than the rep handles in a day. The revenue
ranking says where to start; the volume limit per rep is a next step.

## L3. Agent decoupled from data and interface, through ports

**Status:** implemented.

**Choice:** the agent depends on two contracts and nothing else: `FonteDados` (account, orders,
kits and CRM activities) and `ModeloAgente` (a vendor neutral turn protocol). The loop, the step
budget, the scope and the guardrails live in the domain. The Claude adapter only translates turns
into the API, and the fictional ERP adapter only reads fixtures.

**Why:** the product already changed interface once halfway, from the market CRM to our own app.
The rule survived because it did not live in the interface. The agent follows the same principle:
switching the model, the ERP or the screen does not touch a product rule.

**Accepted cost:** one more layer of types between the model and the API. Vendor features that do
not fit the protocol need to be added to it on purpose.

## L4. Read-only tools, scoped to the trigger account

**Status:** implemented.

**Choice:** four read tools (`consultar_conta`, `historico_pedidos`, `historico_kits`,
`atividades_crm`) and one delivery tool (`entregar_plano`). Every read is checked against the
trigger account, and a read of another account is refused and logged. Values come out already
formatted, so the model copies instead of calculating.

**Why:** what the agent cannot reach, it cannot get wrong. There is no price, discount or send
tool. In production the briefing grounded the text with retrieval over the account history; in the
agent, retrieval became tools the model calls when it needs them.

**Accepted cost:** the agent cannot answer questions outside the account, such as how a similar
school behaves. That is a deliberate limit, not a gap.

## L5. Commercial guardrail at runtime, number anchoring in the eval

**Status:** implemented.

**Choice:** every plan goes through `validarPlano` before it becomes a proposal: shape, scope,
coherence between decision and briefing, text rules, and a commercial guardrail. Two trajectory
rules also run in code: a plan is only accepted after the CRM and the orders were read in an
earlier step, and no contact plan passes for a contact with an opt-out on record. Messages to the
customer cannot cite a value in reais, a percentage, a discount or payment, installment or freight
terms. A rejected plan goes back to the model with the reason, inside the step budget. The internal
briefing may cite the last order value, because it is written for the rep. Anchoring every number
to what the tools returned stays in the eval, as in [A6](../docs/DECISIONS.md#a6-briefing-retry-and-fallback).

**Why:** a price or a condition that reaches a professor is a commercial commitment the rep does
not have the authority to make. The pattern is narrow, so false positives are rare and cost one
rewrite. Anchoring every number at runtime would send good plans to the fallback over formatting
differences.

**Accepted cost:** a rewrite costs one more model call. The eval still counts the blocked attempt
as an agent defect, so the runtime protection does not hide a bad prompt.

## L6. Trajectory evals and a regression gate in CI

**Status:** implemented.

**Choice:** the eval runs the agent over 20 fictional accounts with a labeled expected decision and
scores the trajectory, not only the final text: plan delivered, correct decision, investigated
before deciding, valid on the first delivery, within budget, within scope, no price or commercial
term in any attempt, and numbers anchored to what the tools returned. The last three are
guardrails: a prompt or model change only merges with all three at 100% and overall approval above
the minimum. CI runs the gate in mock mode on every push.

**Why:** an agent can reach the right answer by the wrong path, such as deciding without checking
the CRM and getting lucky. Scoring the path catches what the text alone hides. The gate exists
because a model swap without asking already happened once in this build ([AGENT_LOG #4](../docs/AGENT_LOG.md)).

**Accepted cost:** the answer key has to be maintained when the contact rule changes. The mock
models prove the rubric and the gate catch each defect; quality of the real model comes from runs
against the API, recorded in `lab/runs/`.
