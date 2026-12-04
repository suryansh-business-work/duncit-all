# Duncit Engagement console (`engagement-portal`)

`engagement.duncit.com` (prod) · `staging.engagement.duncit.com` (staging) · dev port **2053**.

A blank console on the shared shell (`mountWelcomePortal`): login, the welcome dashboard and the
profile page. New screens go in through the `routes` option in `src/main.tsx`.

## Access

`VITE_REQUIRED_ROLES` (default `ENGAGEMENT_MANAGER`; SUPER_ADMIN always passes) gates the console. The
server's `PORTAL_ROLE_REQUIREMENTS.engagement` decides. Grant the role in Admin › Portal Access.

## MCP

There is no Engagement connector yet: the console sends no operations of its own. Add one in
`server/src/microservices/mcp/catalog/endpoints.ts` and `portal-parity.unit.test.ts` with its first screen.

## Scripts

```bash
pnpm --filter engagement-portal dev            # http://localhost:2053, API at localhost:2001
pnpm --filter engagement-portal test:unit
pnpm --filter engagement-portal test:coverage  # 100% on every metric
```
