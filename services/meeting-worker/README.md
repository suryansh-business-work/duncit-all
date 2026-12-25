# Meeting Notetaker capture worker

The container behind the AI Meeting Notetaker. On request it opens a Google
Meet link in Chromium, **signed in as the notetaker's own Google account**
(a profile saved on its own volume), joins or asks to join, and only once it is
in the call records the meeting's incoming audio as 16 kHz mono WAV segments.
The API server downloads each finished segment, stores it, and deletes it here.
With a profile nobody has signed in yet, it joins as a guest under the given
display name.

The API server is its only client, over a private Docker network
(`meeting-net`), with a shared secret on every request. It has no public port.
Runs in staging (`deploy/docker-compose.staging.yml`) and production (`deploy/docker-compose.yml`), each with its own key.

## How a session runs

```
LAUNCHING → JOINING → WAITING_ADMISSION → IN_MEETING → LEFT
                    ↘ FAILED (reason_code + plain reason)
```

1. A PulseAudio null sink `notetaker_<id>` is made for the session, and a
   headful Chromium (inside Xvfb) starts on the saved profile with
   `PULSE_SINK` pointing at it.
2. **No permission** is granted and permission prompts are denied: Meet sees no
   camera and no microphone. The pre-join "continue without microphone and
   camera" prompt is dismissed and any device toggle still on is turned off.
3. "Join now", "Ask to join", "Switch here", "Join here too" or "Join anyway" is
   pressed (a guest's name is typed first). In the waiting room the worker waits
   until `admission_timeout_seconds` after `starts_at` (after asking, when no
   time was sent), and at least 3 minutes after asking.
4. In the call (the "Leave call" control exists): ffmpeg starts recording the
   sink's monitor, and `consent_message` is posted in the call's chat (best
   effort: a failure is logged, never fatal).
5. Every 5 s it reads the participant count and listens to what was recorded.
   It leaves when asked, at `max_minutes`, when the meeting ends or it is
   removed, and:
   - `NOBODY_CAME`: nobody else joined by `wait_minutes` after `starts_at`;
   - `ALONE`: everyone who was there has been gone for `alone_minutes`;
   - `SILENCE`: `silence_minutes` without a sound after `starts_at`, with
     `silence_message` posted in the chat `silence_warning_minutes` before.

   A count that cannot be read never restarts the alone countdown unless
   someone is heard.
6. If the browser crashes in the call it rejoins (at most twice) while the
   recording keeps running; after that the session fails with
   `BROWSER_CRASHED`, and what was recorded stays downloadable.

What the page shows is turned into a state by one pure function,
`src/meet/classify.ts`, tested on its own.

| reason_code | When |
|---|---|
| `INVALID_LINK` | "Check your meeting code" / invalid call name |
| `LOGIN_EXPIRED` | Google's sign-in page, or a refusal that shows the profile is signed out |
| `NOT_ALLOWED` | "You can't join this video call" to the signed-in account: invite it |
| `DENIED` | "Someone in the call denied your request" / "You can't join this call" |
| `ADMISSION_TIMEOUT` | Nobody let it in in time |
| `MEETING_ENDED` | The call ended before admission (after admission it is a normal `LEFT`) |
| `VERIFICATION_REQUIRED` | Any captcha / "unusual traffic" / "verify it's you" page |
| `BROWSER_CRASHED` | The browser died while joining, or could not rejoin |
| `CAPTURE_FAILED` | ffmpeg stopped on its own |
| `INTERNAL` | Anything else (browser did not start, join screen never shown, ...) |

A `LEFT` session's reason_code is `LEAVE_REQUESTED`, `MAX_MINUTES`,
`NOBODY_CAME`, `ALONE`, `SILENCE` or `MEETING_ENDED`.

## The Google sign-in

The notetaker's account (`notetaker@duncit.com`) is signed in **once, by a
person**, into the profile on the `meeting-worker-profile` volume. No password
is kept in code, env or a database, nothing types it, and a verification page is
never answered. Staging and production have their own volumes, so each is signed
in separately.

The worker checks the sign-in when it starts, every 6 hours, and when the API
server asks (before a meeting); never while a meeting is using the profile.
Cookies are a credential: never copy the volume into git, an image, a log or an
artifact.

Signing in, on the server (`/opt/duncit-staging` for staging, `/opt/duncit` for
production), with the worker stopped so only one browser uses the profile:

```sh
cd /opt/duncit-staging
docker compose stop meeting-worker
docker compose run --rm --no-deps -p 127.0.0.1:5900:5900 meeting-worker meeting-worker-login
```

It asks for a throwaway VNC password, then opens a normal Chromium on the
profile. From your own machine:

```sh
ssh -L 5900:127.0.0.1:5900 <user>@<server>
```

Point a VNC viewer at `localhost:5900`, sign in, then press Ctrl+C in the server
terminal (this closes the browser and the VNC) and start the worker again:

```sh
docker compose up -d --no-deps meeting-worker
```

The port is published on the server's loopback only, so it is reachable through
the SSH tunnel alone. The browser sandbox stays on.

Signed in, Meet shows the **Google account's name**, not the per-console display
name, and the account may be let in without anyone admitting it (when invited,
or in the same Workspace). The consent message is still posted.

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
| `GET /login` | `{ state: SIGNED_IN \| LOGIN_REQUIRED \| VERIFICATION_REQUIRED \| UNKNOWN, checked_at }` |
| `POST /login/check` | Looks now and answers the same (during a meeting, the last answer) |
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
| `starts_at` | ISO time the meeting is due, optional |
| `wait_minutes` | 1-60, optional (`alone_minutes` when not sent) |
| `silence_minutes` | 0-120, default 0 (off) |
| `silence_warning_minutes` | 0-10, default 1 |
| `silence_message` | up to 500 characters, default none |

A segment is ready when a later one exists or the recording stopped. A janitor
removes sessions that ended more than `SESSION_TTL_HOURS` ago, with their files;
a restart of the container removes everything.

## Configuration

| Variable | Default | |
|---|---|---|
| `MEETING_WORKER_SECRET` | (required, 32+ characters) | Shared with the API server; the deploy derives it from the stack's own JWT secret (HMAC of `duncit-meeting-worker-v1`) and writes `meeting-worker.env` in the stack directory (`/opt/duncit-staging` or `/opt/duncit`) for both containers |
| `MAX_SESSIONS` | `1` | Always 1: one saved profile holds one browser; a higher value is read as 1 |
| `PROFILE_DIR` | `/profile` | The saved Chromium profile with the Google sign-in |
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
call's media.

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
