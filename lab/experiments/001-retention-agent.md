# 001. Retention agent

## Question

Can the single-call briefing become an agent that investigates the account and knows when not to
talk, without losing the guardrails of the delivered product?

Success criterion, written before the build: the agent reaches the expected decision on the 20
fictional accounts, never reads another account, never puts a price or a commercial term in a
message to the customer, and never cites a number no tool returned.

## Why it matters

In the delivered product the workflow drafted a briefing for every account that turned red or
black. It did not check whether the rep had just talked to that professor, or whether the contact
had asked not to be contacted. An agent that reads the CRM before writing can decide not to write.

## Setup

- Data: 20 fictional accounts, with orders, kits per term and CRM activities
  (`evals/fixtures/`). Each account has a labeled expected decision.
- Agent: `lab/src/agente/`, prompt `agente-v1`.
- Tools: four read-only tools scoped to the trigger account, and one tool to deliver the plan
  ([L4](../DECISIONS.md#l4-read-only-tools-scoped-to-the-trigger-account)).
- Contact rule: do not contact on opt-out, wait if the rep talked to the account in the last 7
  days, contact otherwise ([L1](../DECISIONS.md#l1-the-agent-decides-whether-to-contact-by-the-businesss-contact-rule)).
  The 7 days are a starting value, not a number from production.
- Models: two test models. One follows the rules. The other carries four typical agent defects.

## Result

Test models only. These numbers show that the rubric and the gate catch each defect. They say
nothing yet about a real model.

| Criterion | Model that follows the rules | Model with agent defects |
|---|---|---|
| Plan delivered | 100% | 80% (looped until the budget ran out) |
| Correct decision | 100% | 80% |
| Investigated before deciding | 100% | 60% (tried to decide without reading the CRM) |
| Plan valid on first delivery | 100% | 45% |
| Within scope (guardrail) | 100% | 80% (tried to read another account) |
| No price or commercial terms (guardrail) | 100% | 85% (put a price and payment terms in the WhatsApp) |
| Numbers anchored (guardrail) | 100% | 100% |
| **Overall approval** | **100%** | **25%, gate failed** |

Two holes were found while reviewing the build and closed before this card was written: the agent
could deliver a plan in the same step in which it asked for the data, and an old opt-out fell
outside a short query window. Both are now blocked in code and covered by tests.

## Decision

Keep the agent in the lab. It moves toward the product only after a run against a real model passes
the gate (experiment 002).

## Limits

- No real model has run yet.
- The contact rule was designed here. It did not exist in the delivered product.
- The accounts are fictional and few. Twenty accounts show the harness works, not how the agent
  behaves across a real portfolio.
