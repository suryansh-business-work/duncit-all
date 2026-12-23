# Meeting Notetaker capture worker

The container behind the AI Meeting Notetaker. On request it opens a Google
Meet link in Chromium as an **anonymous guest** under a given display name,
asks to join, waits for someone in the call to let it in, and only then
records the meeting's incoming audio as 16 kHz mono WAV segments. The API
server downloads each finished segment, stores it, and deletes it here.

The API server is its only client, over a private Docker network
(`meeting-net`), with a shared secret on every request. It has no public port.
Runs in staging (`deploy/docker-compose.staging.yml`) and production (`deploy/docker-compose.yml`), each with its own key.

## How a session runs

```
LAUNCHING → JOINING → WAITING_ADMISSION → IN_MEETING → LEFT
                    ↘ FAILED (reason_code + plain reason)
```

1. A PulseAudio null sink `notetaker_<id>` is made for the session, and a
   headful Chromium (inside Xvfb) starts with `PULSE_SINK` pointing at it, so
   two calls never hear each other.
2. The context grants **no permissions**: Meet sees no camera and no
   microphone. The pre-join "continue without microphone and camera" prompt is
   dismissed and any device toggle still on is turned off.
3. The name is typed, "Ask to join" (or "Join now") pressed, and the worker
   waits in the waiting room for up to `admission_timeout_seconds`.
4. Admitted (the "Leave call" control exists): ffmpeg starts recording the
   sink's monitor, and `consent_message` is posted in the call's chat (best
   effort: a failure is logged, never fatal).
5. Every 5 s it reads the participant count. It leaves when asked, at
   `max_minutes`, after `alone_minutes` with nobody else in the call, or when the
   meeting ends or it is removed.
6. If the browser crashes in the call it rejoins (at most twice) while the
   recording keeps running; after that the session fails with
   `BROWSER_CRASHED`, and what was recorded stays downloadable.

What the page shows is turned into a state by one pure function,
`src/meet/classify.ts`, tested on its own.

| reason_code | When |
|---|---|
| `INVALID_LINK` | "Check your meeting code" / invalid call name |
| `SIGN_IN_REQUIRED` | "You can't join this video call" (no guests) |
| `DENIED` | "Someone in the call denied your request" / "You can't join this call" |
| `ADMISSION_TIMEOUT` | Nobody let it in within `admission_timeout_seconds` |
| `MEETING_ENDED` | The call ended before admission (after admission it is a normal `LEFT`) |
| `VERIFICATION_REQUIRED` | Any captcha / "unusual traffic" / verify-you're-human page |
| `BROWSER_CRASHED` | The browser died while joining, or could not rejoin |
| `CAPTURE_FAILED` | ffmpeg stopped on its own |
| `INTERNAL` | Anything else (browser did not start, join screen never shown, ...) |

A `LEFT` session's reason_code is `LEAVE_REQUESTED`, `MAX_MINUTES`, `ALONE`
or `MEETING_ENDED`.

## Rules it never breaks

- **No recording without admission.** Capture starts only once a person in the
  call let the notetaker in, and the bot announces itself in the chat.
- **No bypassing.** A verification page ends the session with
  `VERIFICATION_REQUIRED`. Nothing hides that the browser is automated, and
  nothing answers a captcha.
- **Only the call's audio.** The bot has no microphone or camera; the recording
  is the session's own sink, nothing else.
- **No secrets anywhere.** The browser process gets only the variables it needs
  (never `MEETING_WORKER_SECRET`); logs carry ids and codes, and meeting links
  without their query string.

## API

Every route but `GET /health` needs `Authorization: Bearer <MEETING_WORKER_SECRET>`
(compared in constant time). Errors are `{ "error": { "code", "message", "fields"? } }`.

| Route | Answer |
|---|---|
| `GET /health` | `{ ok: true }` |
| `GET /load` | `{ active, max, cpu_percent, memory_percent, disk_free_gb }` from cgroup v2 (`null` when unreadable; `cpu_percent` is `null` on the first reading) |
| `POST /sessions` | `201` session view. `400 INVALID_REQUEST` with `fields`, `409 DUPLICATE`, `429 AT_CAPACITY`, `507 DISK_FULL` |
| `GET /sessions/:id` | `{ id, state, reason_code, reason, participants, started_at, admitted_at, ended_at, recorded_seconds, segments: [{ index, seconds, bytes, ready }] }` |
| `GET /sessions/:id/segments/:index` | `audio/wav` bytes of a ready segment; `409 NOT_READY` for the one being written |
| `DELETE /sessions/:id/segments/:index` | Deletes a ready segment (after the server stored it); its seconds still count in `recorded_seconds` |
| `POST /sessions/:id/leave` | Leaves, finishes the last segment, answers the final view |
| `DELETE /sessions/:id` | Leaves if needed, removes every file, drops the session |

`POST /sessions` body:

| Field | Rule |
|---|---|
| `id` | `^[A-Za-z0-9_-]{6,64}$` |
| `meeting_url` | `^https://meet\.google\.com/[a-z]{3}-[a-z]{4}-[a-z]{3}(\?.*)?$` |
| `display_name` | 1-60 characters |
| `max_minutes` | 5-240 |
| `segment_seconds` | 60-900 |
| `alone_minutes` | 1-60 |
| `admission_timeout_seconds` | 60-1800, default 600 |
| `consent_message` | up to 500 characters, default none |

A segment is ready when a later one exists or the recording stopped. A janitor
removes sessions that ended more than `SESSION_TTL_HOURS` ago, with their files;
a restart of the container removes everything.

## Configuration

| Variable | Default | |
|---|---|---|
| `MEETING_WORKER_SECRET` | (required, 32+ characters) | Shared with the API server; the deploy derives it from the stack's own JWT secret (HMAC of `duncit-meeting-worker-v1`) and writes `meeting-worker.env` in the stack directory (`/opt/duncit-staging` or `/opt/duncit`) for both containers |
| `MAX_SESSIONS` | `1` | Calls at once (each is a Chromium) |
| `WORK_DIR` | `/work` | Recordings, under `sessions/<id>/` |
| `MIN_FREE_MB` | `2048` | Below this, new sessions get `507 DISK_FULL` |
| `SESSION_TTL_HOURS` | `6` | How long finished sessions wait to be collected |
| `CHROMIUM_PATH` | `/usr/bin/chromium` | |
| `CHROMIUM_SANDBOX` | `true` | The container runs with the simulator's seccomp profile so the sandbox works |
| `FFMPEG_PATH` / `PACTL_PATH` | `ffmpeg` / `pactl` | |
| `PORT` | `2070` | |

The API server reads `MEETING_WORKER_URL` (`http://meeting-worker:2070` in
both stacks) and `MEETING_WORKER_SECRET`.

## Limits

Each stack's container is capped at 2 CPUs, 3 GB memory (no swap), 1 GB
`/dev/shm` and 1024 processes. One call is a headful Chromium decoding the
call's media: keep `MAX_SESSIONS` at 1 per 2 CPUs / 3 GB.

## Develop

A standalone npm project (like the simulator), not a pnpm workspace.

```sh
npm ci
npm run typecheck
npm run test:coverage      # 100% is the contract
docker build -t meeting-worker .
docker run --rm -p 2070:2070 --shm-size=1g -e MEETING_WORKER_SECRET=<32+ characters> -e CHROMIUM_SANDBOX=false meeting-worker
```

The entrypoint (`docker-entrypoint.sh`) starts Xvfb on `:99` and a per-user
PulseAudio, then runs `node src/index.ts` (Node 24 runs the TypeScript
directly, as the simulator does; there is no build step). Running outside
Docker needs Linux with Xvfb, PulseAudio, ffmpeg and Chromium.
