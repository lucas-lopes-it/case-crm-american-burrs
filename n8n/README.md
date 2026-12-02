# n8n workflows

Sanitized reconstructions of the two integration workflows that kept the ERP and the CRM in sync in
production. Credentials are read from environment variables, and nothing here carries a key, a
token, an account ID or a webhook ID from the real environment.

| Workflow | Trigger | What it does |
|---|---|---|
| `erp-para-crm-gestao-de-carteira.json` | Every 15 minutes | Reads the partners changed in the ERP in the last 30 minutes, routes each one to people or organizations, assigns the CRM owner by matching the ERP salesperson's email, upserts in the CRM and writes the CRM ID back to the ERP |
| `crm-para-erp-criacao-com-porteiro.json` | CRM webhook | When a company is created or edited in the CRM, checks whether the document already exists in the ERP. If it does, only the link is written and no registration data is touched. If it does not, the partner is created |

## The decisions inside them

- **Only what changed.** The job runs every 15 minutes and looks 30 minutes back. The overlap covers
  processing delay, and the upsert makes the repetition harmless
  ([A11](../docs/DECISIONS.md#a11-delta-sync-with-an-overlap-window-and-upsert)).
- **Nobody is left without an owner.** The ERP salesperson is matched to the CRM user by email.
  With no match, the account goes to a default user who redistributes it later
  ([A12](../docs/DECISIONS.md#a12-portfolio-owner-matched-by-email-with-a-default-owner)).
- **The gatekeeper.** The ERP is the source of truth, and the CRM never overwrites or duplicates a
  record there ([A13](../docs/DECISIONS.md#a13-the-gatekeeper-the-crm-never-overwrites-the-erp)).
- **One write at a time.** CRM writes go one by one with a pause, to stay under the API rate limit.

The same rules live as tested code in `src/domain/sincronizacao.ts`. The code nodes in the workflows
mirror those functions.

## Environment variables

`ERP_APPKEY`, `ERP_TOKEN`, `ERP_USERNAME`, `ERP_PASSWORD`, `ERP_DEFAULT_CODVEND`,
`ERP_DEFAULT_CODCID`, `CRM_API_TOKEN`, `CRM_DEFAULT_OWNER_ID`.

## What is verified

A test checks that both files parse, that every connection points to a node that exists and that no
literal secret appears in them (`tests/n8n-workflows.test.ts`). They were not imported into a live
n8n instance in this repository.
