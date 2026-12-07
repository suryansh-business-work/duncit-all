#!/usr/bin/env node
/**
 * The check `main` requires (.github/workflows/merge-ready.yml): waits for the
 * staging push runs of the pull request's head commit and fails unless every
 * one of them passed. See scripts/lib/merge-ready.mjs for what it waits for.
 *
 * Needs GH_TOKEN, REPO, HEAD_SHA, HEAD_REPO and HEAD_REF.
 */
import { main } from './lib/merge-ready.mjs';

process.exitCode = await main({ env: process.env });
