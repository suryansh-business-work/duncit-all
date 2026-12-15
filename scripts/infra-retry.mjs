#!/usr/bin/env node
/**
 * Re-runs an app build that failed only because GitHub had no machine for it
 * or the runner could not reach the server
 * (.github/workflows/infra-retry.yml). See scripts/lib/infra-retry.mjs.
 *
 * Needs GH_TOKEN, REPO, RUN_ID and RUN_ATTEMPT.
 */
import { main } from './lib/infra-retry.mjs';

process.exitCode = await main({ env: process.env });
