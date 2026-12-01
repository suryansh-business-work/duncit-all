# Duncit Workflows console (`workflows-portal`)

`workflows.duncit.com` (prod) · `staging.workflows.duncit.com` (staging) · dev port **2051**.

Workflows do repeated Duncit work by themselves. A workflow is a drawing of steps; the server
(`server/src/modules/ai/workflow`) runs it.

## Screens

| Path | What it is |
| --- | --- |
| `/` | Dashboard, every panel can be moved (`DuncitDashboard`, `workflows.overview`) |
| `/workflows`, `/workflows/:id` | The table, and the canvas (React Flow) with palette, step settings, figures, inputs, insights, versions |
| `/runs`, `/runs/:id` | History, and one run: live, replay, pause / stop / retry / take changes back, input and output of each step |
| `/scheduler` | Cron schedules with a preview |
| `/approvals` | What waits for a person |
| `/decisions` | Agentic decision logs and the lessons AI is told |
| `/settings` | Limits, AI model, kill switch, safety |

## How it is built

- `src/graphql/operations.ts` holds every operation, `src/graphql/cache.ts` the Apollo rules: a step's id is unique
  only inside its workflow, so steps and arrows are never cached on their own.
- A step's settings form is drawn from what `workflowNodeKinds` answers (`pages/builder/step`). A new kind on the
  server needs only a look here (`lib/kinds.tsx`) and its copy (`packages/i18n/src/bundles/workflows.ts`).
- `canvas/` is shared by the builder and the run page. `canvas/graph.ts` is the only place that knows both the
  API's and React Flow's shapes.

## Access

`VITE_REQUIRED_ROLES` (default `WORKFLOWS_MANAGER`; SUPER_ADMIN always passes) gates the console. The
server's `PORTAL_ROLE_REQUIREMENTS.workflows` decides. Grant the role in Admin › Portal Access.

## MCP

Every operation of this console is a tool on the `workflows` connector, except answering an approval, trusting a
step and the safety settings. See `server/src/microservices/mcp/README.md`; `portal-parity.unit.test.ts` fails on an
operation that is not a tool.

## Scripts

```bash
pnpm --filter workflows-portal dev            # http://localhost:2051, API at localhost:2001
pnpm --filter workflows-portal test:unit
pnpm --filter workflows-portal test:coverage  # 85% on every metric
```
