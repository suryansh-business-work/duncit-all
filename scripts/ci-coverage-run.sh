#!/usr/bin/env bash
# Runs `test:coverage` for every pnpm workspace matched by the given filters.
#
#   scripts/ci-coverage-run.sh <label> <pnpm-filter> [pnpm-filter...]
#
# WHY THIS EXISTS
# ---------------
# Two workflows need the exact same thing — sonar.yml (which feeds the scanner)
# and coverage.yml (which feeds Codecov and the PR comment). This was inlined in
# sonar.yml, and a second copy in coverage.yml would be two places for "how a
# workspace's coverage is produced" to drift (rule 34).
#
# CONTRACT: this script NEVER fails the step. Coverage is evidence, not a gate —
# a workspace whose own threshold is unmet, or whose suites are red, must still
# hand up the lcov it did write (every vitest config here sets
# `reportOnFailure: true` for precisely that reason). A non-zero exit would throw
# the other workspaces' reports away with it.
#
# MACHINE-READABLE RESULTS. Beside each log, the run also leaves
# `<results>/<workspace>.unit.json` for the Tests console (tests.duncit.com):
# the runner's own JSON report, test by test, compacted with the coverage the
# workspace wrote (scripts/report-unit-run.mjs meta). The flags that ask for it
# are APPENDED to the workspace's own `test:coverage` — no `--` separator,
# because pnpm forwards whatever follows the script name and a literal `--`
# would turn vitest's flags into file filters. The default reporter (and, on
# Actions, the github-actions one vitest adds by itself when no reporter is
# named) stays, so the log and the ratchet that reads it are unchanged.
#
# A caller that DOES gate on a workspace's own thresholds (sonar.yml's package
# groups) reads <log dir>/failed-workspaces.txt: one line per run that did not
# succeed, empty when all did. No file at all means this script did not finish,
# so that caller fails too.
#
# Env:
#   COVERAGE_TIMEOUT      per-workspace time box (default 60m)
#   COVERAGE_LOG_DIR      where the full per-workspace logs are written (default test-logs)
#   COVERAGE_RESULTS_DIR  where the per-workspace results go (default <log dir>/results)
#   COVERAGE_SHARD        run one part of a jest or vitest workspace, e.g. 2/4 (default:
#                         all of it). The part's lcov is written to coverage/shard<i> and
#                         kept beside its results, so the report can add the parts'
#                         coverage up. Several parts ("1/16 9/16") run at the same time,
#                         each as its own test process with its own log and results —
#                         for the server that also means an in-memory MongoDB of its own.
set +e

LABEL="$1"
shift

TIMEOUT="${COVERAGE_TIMEOUT:-60m}"
LOG_DIR="${COVERAGE_LOG_DIR:-test-logs}"
mkdir -p "$LOG_DIR"
RESULTS_DIR="${COVERAGE_RESULTS_DIR:-$LOG_DIR/results}"
mkdir -p "$RESULTS_DIR"
# Absolute, because each runner writes its report from its own workspace dir.
RESULTS_ABS=$(cd "$RESULTS_DIR" && pwd)
REPORTER="$(cd "$(dirname "$0")" && pwd)/report-unit-run.mjs"

# Resolve the filters to workspace names (and their directories) through pnpm
# itself, so a new package under ./packages is picked up with no edit here.
args=()
for f in "$@"; do args+=(--filter "$f"); done
mapfile -t WORKSPACES < <(pnpm list -r --depth -1 --json "${args[@]}" |
  node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{
    for (const w of JSON.parse(s)) if (w.path && w.name) console.log(w.name + "\t" + w.path);
  })')

echo "group $LABEL: ${#WORKSPACES[@]} workspace(s): ${WORKSPACES[*]%%$'\t'*}"

# One workspace, or one part of it: run, record, keep the log. Answers the
# runner's exit code. Safe to run beside another part of the same workspace:
# every file it writes carries the part's number.
run_part() {
  local ws="$1" wsdir="$2" runner="$3" shard="$4"
  local slug tag="" covdir="coverage" raw plain ansi code started elapsed
  local extra=()
  slug=$(printf '%s' "$ws" | tr -c 'A-Za-z0-9._-' '_')
  if [ -n "$shard" ]; then
    tag=".shard${shard%%/*}"
    covdir="coverage/shard${shard%%/*}"
  fi
  raw="$RESULTS_ABS/$slug$tag.raw.json"
  rm -f "$raw"
  case "$runner" in
    vitest)
      extra=(--reporter=default --reporter=json "--outputFile.json=$raw")
      if [ "$GITHUB_ACTIONS" = "true" ]; then extra+=(--reporter=github-actions); fi
      if [ -n "$shard" ]; then extra+=("--shard=$shard" "--coverage.reportsDirectory=$covdir"); fi
      ;;
    jest)
      extra=(--json "--outputFile=$raw")
      if [ -n "$shard" ]; then extra+=("--shard=$shard" "--coverageDirectory=$covdir"); fi
      ;;
    *) ;;
  esac
  ansi=$(mktemp)
  started=$(date +%s%3N)
  timeout "$TIMEOUT" pnpm --filter "$ws" --if-present test:coverage "${extra[@]}" > "$ansi" 2>&1
  code=$?
  elapsed=$(( $(date +%s%3N) - started ))
  # Best-effort: the reporter never fails, and a missing results file only
  # means the console shows this workspace as unreported.
  node "$REPORTER" meta --dir "$wsdir" --workspace "$ws" --group "$LABEL" --runner "$runner" \
    --exit "$code" --duration-ms "$elapsed" --raw "$raw" --out "$RESULTS_ABS/$slug$tag.unit.json" --shard="$shard"
  if [ -n "$shard" ] && [ -f "$wsdir/$covdir/lcov.info" ]; then
    cp "$wsdir/$covdir/lcov.info" "$RESULTS_ABS/$slug$tag.shard.info"
  fi
  # Keep the FULL output for EVERY workspace, colour codes stripped. The
  # summaries below are cut to 160 chars and de-duplicated, which shows THAT a
  # suite died but never why — the stack frame naming the missing provider is
  # exactly the part that gets cut off.
  plain="$LOG_DIR/$slug$tag.log"
  sed 's/\x1b\[[0-9;]*m//g' "$ansi" > "$plain"
  rm -f "$ansi"
  return "$code"
}

# What the job log says about one finished part.
report_part() {
  local name="$1" code="$2" plain="$3"
  if [ "$code" -eq 0 ]; then
    echo "ok   $name"
    return
  fi
  echo "::group::coverage FAILED $name (exit $code)"
  # A suite that DIES contributes no coverage for everything it would have
  # exercised, so the list of failing suites IS the coverage gap. jest and
  # vitest both print "FAIL <path>", so one grep serves every workspace.
  echo "--- failing suites ---"
  grep -a 'FAIL' "$plain" | sed 's/^[[:space:]]*//' | cut -c1-160 | sort -u | head -200
  echo "--- error headlines ---"
  grep -aE 'Error:|Error :|Invariant|Unable to find|Cannot find|not a function|No QueryClient|not wrapped' "$plain" |
    sed 's/^[[:space:]]*//' | cut -c1-160 | sort | uniq -c | sort -rn | head -40
  echo "--- totals / thresholds ---"
  grep -aE 'Test Suites:|Tests:|Test Files|does not meet|ERROR: Coverage' "$plain" | tail -20
  echo "::endgroup::"
}

read -r -a SHARDS <<< "$COVERAGE_SHARD"
failed=()
rm -f "$LOG_DIR/failed-workspaces.txt"
for entry in "${WORKSPACES[@]}"; do
  ws="${entry%%$'\t'*}"
  wsdir="${entry#*$'\t'}"
  slug=$(printf '%s' "$ws" | tr -c 'A-Za-z0-9._-' '_')
  runner=$(node "$REPORTER" runner "$wsdir" 2>/dev/null)
  # Only jest and vitest can run a part of a suite; anything else runs once, whole.
  parts=("")
  case "$runner" in
    vitest | jest) if [ ${#SHARDS[@]} -gt 0 ]; then parts=("${SHARDS[@]}"); fi ;;
    *) runner=none ;;
  esac
  # Each workspace is time-boxed so one hang cannot eat the group. Its parts run
  # side by side; their summaries are printed once all have finished.
  pids=()
  for shard in "${parts[@]}"; do
    run_part "$ws" "$wsdir" "$runner" "$shard" &
    pids+=("$!")
  done
  for i in "${!parts[@]}"; do
    wait "${pids[$i]}"
    code=$?
    shard="${parts[$i]}"
    name="$ws${shard:+ [$shard]}"
    tag="${shard:+.shard${shard%%/*}}"
    report_part "$name" "$code" "$LOG_DIR/$slug$tag.log"
    if [ "$code" -ne 0 ]; then failed+=("$name($code)"); fi
  done
done

if [ ${#WORKSPACES[@]} -eq 0 ]; then failed+=("no workspace matched $*"); fi
: > "$LOG_DIR/failed-workspaces.txt"
if [ ${#failed[@]} -gt 0 ]; then
  printf '%s\n' "${failed[@]}" > "$LOG_DIR/failed-workspaces.txt"
  echo "::warning::coverage run did not succeed for: ${failed[*]}"
fi
exit 0
