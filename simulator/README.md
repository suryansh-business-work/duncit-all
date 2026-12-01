# App Web Simulator worker

The isolated container behind Tech portal › App Web Simulator. The API server
(`server/src/modules/platform/simulator`) is its only client, over a private
Docker network, with a shared secret on every request. It has no public port.

| Role | Container | Does |
|---|---|---|
| `browser` | `simulator` | Opens real browsers (Playwright), one process per session, streams and records them (ffmpeg) |
| `render` | `simulator-render` | Renders finished videos (Remotion + ffmpeg), one at a time |

## Safety

- **Egress**: every connection of a browser goes through `net/egressProxy.ts`. Exact host allowlist, port 443 only, the checked address is the one connected to (no DNS rebinding), private and metadata addresses refused.
- **Production is read-only** unless a person with the permission asked otherwise: `browser/requestPolicy.ts` parses each GraphQL request and refuses mutations.
- **Privacy guard** (`browser/pageGuard.ts`) hides passwords, codes, cards, contacts and account numbers before a frame is painted. While it does not answer for the page on screen no frame is kept, shown or recorded; after 3 seconds the recording pauses itself.
- **Credentials** are arguments of one sign-in (`auth/login.ts`): never stored, logged, put in an event or echoed.
- No step runs script in the page, reads a caller's path, or types into a password, code or card field.
- The browsers’ sandboxes stay on (`deploy/simulator-seccomp.json` allows the user namespaces and the `chroot` they need, and nothing that reaches the host).
- Every session starts with the tracking question answered “Reject all” (`browser/consent.ts`): the sheet covers no button, and no visit is counted.

## Develop

A standalone npm project (like the WhatsApp gateway), not a pnpm workspace.

```sh
npm ci
npm run typecheck
npm run test:coverage      # 100% is the contract
SIMULATOR_SECRET=<32+ characters> SIMULATOR_CHROMIUM_CHANNEL=msedge npm start
```

Configuration is `src/config.ts`. The video composition is
`portals/tech/src/pages/app-web-simulator/composition`, bundled into the image
by `npm run build:composition`.
