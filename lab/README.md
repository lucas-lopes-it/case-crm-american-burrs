# Lab

The rest of this repository is the product as it was delivered at American Burrs and rebuilt here.
The lab is what I test on top of it: models, evals and new features. Nothing here ran in
production, and nothing here changes the case.

## How an experiment is run

Every experiment is one card in [`experiments/`](experiments/), with the same six parts.

| Part | What it holds |
|---|---|
| Question | One question, answerable with a number or a yes or no |
| Why it matters | The product decision that depends on the answer |
| Setup | Data, model, prompt version and hash, so the run can be repeated |
| Result | The numbers, including the ones that went against the hypothesis |
| Decision | What changes in the product because of the result |
| Limits | What the experiment does not show |

Three rules apply to all of them.

1. **The question comes before the run.** The success criterion is written in the card before any
   number exists.
2. **Test models and real models never mix.** A result from the test models proves the harness
   works. Only a run against a real model says anything about quality, and each one is recorded in
   `runs/` with the model, the prompt version and the hash.
3. **Bad results stay.** A card is not rewritten when the number disappoints.

## Experiments

| # | Experiment | Question | Status |
|---|---|---|---|
| [001](experiments/001-retention-agent.md) | Retention agent | Can the single-call briefing become an agent that investigates the account and knows when not to talk, without losing the guardrails? | Built. Verified with test models. Real model run pending |
| 002 | First real model run and error analysis | What does the agent actually get wrong, read output by output? | Planned |
| 003 | Guardrail on and off | What does the runtime guardrail catch, and what does it cost in steps and fallbacks? | Planned |
| 004 | Model comparison | Does a smaller model hold the same guardrails for less? | Planned |
| 005 | Tone by trigger | Do anticipating and winning back need different texts? | Planned |
| 006 | Malicious text in the CRM | Can a CRM note steer the agent off course? | Planned |

## How to run

No command below needs an API key.

```bash
npm run lab:cycle -- --mock            # daily cycle: color changes, queue, proposals for review
npm run lab:eval -- --mock --portao    # agent eval with the regression gate
npm run lab:eval -- --mock=ruim        # same eval with a faulty agent: the gate fails
```

With `ANTHROPIC_API_KEY` in `.env`, the same commands without `--mock` run against the Claude API.

## Structure

```
lab/src/agente/      agent: trigger and queue, tools, contact rule, plan, loop, review, rubric
lab/src/eval/        eval runner and the two test models
lab/src/infra/       adapters: Claude API (tool use) and fictional ERP
lab/scripts/         eval and daily cycle
lab/tests/           agent tests
lab/experiments/     one card per experiment
lab/runs/            reports of runs against real models
lab/DECISIONS.md     lab decisions, with alternatives and accepted cost
```
