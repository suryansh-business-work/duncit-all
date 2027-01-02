# CI pipeline: what runs, what is skipped, how to rerun

Every push to `staging`/`main` checks only what the change can reach, and
remembers what already passed so a red run does not cost a full re-run.

## How a run decides what to do

| Workflow | Selects work by | Remembers passes in |
| --- | --- | --- |
| Shared Gates | nothing to select: plain node gates, MCP gate, jscpd and lint on every push | — |
| Portals CI | `scripts/ci-affected.mjs plan --under portals/` | cache `ci-ledger-portals-<branch>-*` |
| Apps CI | `scripts/ci-affected.mjs plan --under app/` | — (two jobs, a few minutes) |
| Android / iOS Build | `plan --under app/mobile-app` + server `*.schema.ts` | — (no build when the app did not change) |
| SonarQube (all coverage, incl. the shared packages) | `scripts/ci-affected.mjs hash` per coverage group | cache `coverage-<group>-<hash>` |
| deploy | `dorny/paths-filter` + `scripts/ci-deploy-gate.mjs gate` | cache `ci-ledger-deploy-<branch>-*` |

**Selection.** `plan` diffs HEAD against the last commit the same workflow
passed on the branch (a PR diffs against its base), and selects every workspace
whose files, or whose `@duncit/*` dependencies' files, changed. A root config
file (lockfile, `tsconfig.base.json`, …) or the workflow itself selects
everything.

**Checkpoint.** "Last green run" is one commit for the whole workflow, so on its
own, one red workspace made the fix commit re-check everything since that green
run. The ledgers fix that:

- Portals: after each workspace passes, `<dir> <content key>` is
  recorded. The key covers the workspace's tree, its transitive `@duncit/*`
  deps, the root files and the workflow file. The next plan drops a selected
  workspace whose key is already recorded.
- Deploy: after the health check passes, each restarted service's input key is
  recorded as **live**. The key covers every file its paths-filter globs match,
  `deploy.yml`, and a one-way digest of the secrets the builds bake in
  (rotate a secret and every service rebuilds). Only the latest live key per
  service counts, so a revert to older content still rebuilds.

A key never matches stale work: any change to source, a dependency, the
lockfile, root config, the workflow or a secret produces a new key.

**Retries.** Only network steps retry: image pushes and the remote redeploy
(`nick-fields/retry`), and the VPS file push (connection failures only, exit
255, with 10/20/40s backoff). Typecheck, lint, test and build failures are
deterministic and fail at once.

## Where the time goes

The repository shares one limit of about 20 jobs running at once (5 of them
macOS) across every workflow, so a push that touches everything is bounded by
total runner-minutes, not by its longest job. A job added or duplicated delays
everything queued behind it.

- **Coverage (`sonar.yml`)** runs the unit suites, and is the only place CI
  runs the server, shared-package, mWeb and member-app ones.
  - Each `server-N` runner runs two of sixteen jest shards side by side, each
    with its own in-memory MongoDB.
  - `marketing` is two vitest shards.
  - The shared packages are split over four runners by test-file count
    (`ci-affected.mjs split`). Those four jobs are `strict`: a package whose
    suite or coverage threshold fails makes the job red.
- **Verdicts.** `Tests passed` is what `merge-ready` waits for.
  `Build and analyze`, the check branch protection on `main` requires, is the
  same verdict. The scan itself is `SonarQube scan (advisory)`: it still runs on
  every staging push, and nothing waits for it.
- **`merge-ready`** is the check that also covers Shared Gates, the staging
  deploy and the Server/Portals/Apps/Websites CI. `Build and analyze` covers the
  tests only, so branch protection needs `merge-ready` as a required check for a
  merge to wait for the deploy.
- **Deploy images** built from Node sources have no `type=gha` layer cache. Every
  commit changed the copied sources, so no layer was ever reused, while writing
  the cache cost minutes per image and evicted the Gradle caches. The
  images that install system packages (speech-intelligence, open-wa-server,
  simulator, meeting-worker) keep it.
- **Deploy typecheck.** `.github/actions/portal-ci` runs `tsc` on the runner only
  when the image build does not run it (`scripts/ci-typecheck-needed.mjs`). For
  the Vite portals a type error now shows in the image build step.
- A deploy waits for the previous commit's deploy to finish. Pushing many small
  commits in a row queues them; one push of the same work is faster.

## After a red run

1. Read the failure: `gh run view <run-id> --log-failed`. A shard lists every
   workspace that failed at its end (`Failed: …`), not just the first.
2. **Code failure:** push the fix. The next run re-checks only the failed
   workspaces plus whatever the fix touches; deploy rebuilds only the services
   not already live with identical inputs.
   A red `Coverage — …` job names the failing files in its `Test failure
   ratchet` step, or the failing package in `Package suites hold their own
   coverage thresholds`.
3. **Transient failure, no code change** (runner lost, registry 429): use
   **Re-run failed jobs** on the run page, or
   `gh run rerun <run-id> --failed`. Successful jobs of that run are kept.

## Forcing a full, clean run

- **Any CI workflow:** run it with `workflow_dispatch` (Actions → the workflow →
  Run workflow). A manual run has no diff base and checks every workspace.
- **Coverage:** a group whose code did not change replays its cached result. To
  run it again, delete its `coverage-<group>-` cache (`gh cache list --key
  coverage-<group>-`).
- **Deploy:** `workflow_dispatch` with `services: all` rebuilds and redeploys
  every image whatever the ledger says, and resets those services' ledger
  entries.
- **Discard a ledger** (e.g. after a manual change on the VPS outside CI):
  delete its caches, then the next run falls back to plain diff selection:

  ```sh
  gh cache list --key ci-ledger-deploy-staging-
  gh cache delete <id>        # or: gh cache delete --all
  ```

No extra secrets, variables or cache configuration are needed: ledgers live in
the repository's GitHub Actions cache (scoped per branch; a PR also reads its
base branch's ledger), and every script is dependency-free Node.
