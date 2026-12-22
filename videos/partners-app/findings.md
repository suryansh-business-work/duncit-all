# Partners app: bugs and ideas found while recording

| Local ID | Video | Severity | What happens | Steps | Why / suggested fix | Confirmed | Evidence |
|---|---|---|---|---|---|---|---|
| PAR-S01 | pipeline | medium | Tutorial pipeline: `mine-support/run-mine.mjs` (copied by other agents) calls `runRenditions()` without `await` while it already holds `locks/render.lock`; renditions then waits on its own lock, so only the 1080p master is collected ("1/1 of 4"). | Run run-mine for any video, read the ledger renditions column | Await renditions after releasing the outer lock (fixed in `mine-partners/run-par.mjs`) | confirmed (PAR-001 ledger 1/1 of 4) | pipeline/logs/par-PAR-001.log |
