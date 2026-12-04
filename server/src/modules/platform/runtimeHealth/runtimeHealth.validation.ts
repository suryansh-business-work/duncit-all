import { z } from 'zod';
import { DEPLOYMENT_STATUSES } from './runtimeDeployment.model';

/**
 * What the deploy workflow may report. Every string is bounded: the endpoint
 * sits on the public API, so the body is untrusted until it parses.
 */
const SERVICE_NAME = /^[a-z0-9-]{1,40}$/;
const GIT_SHA = /^[0-9a-f]{7,40}$/;
const RUN_ID = /^[\w.-]{1,64}$/;

export const SMOKE_SUMMARY_MAX = 2_000;
export const NOTES_MAX = 1_000;

export const deploymentReportSchema = z
  .object({
    run_id: z.string().regex(RUN_ID, 'run_id must be 1-64 letters, digits, dots, dashes or underscores'),
    run_url: z.url({ protocol: /^https$/ }).max(500).optional(),
    release: z.string().regex(GIT_SHA, 'release must be a 7-40 character lowercase git sha'),
    services: z
      .array(z.string().regex(SERVICE_NAME, 'a service name is 1-40 lowercase letters, digits or dashes'))
      .max(50)
      .default([]),
    status: z.enum(DEPLOYMENT_STATUSES),
    smoke_passed: z.boolean().optional(),
    smoke_summary: z.string().max(SMOKE_SUMMARY_MAX).optional(),
    rolled_back: z.boolean().optional(),
    notes: z.string().max(NOTES_MAX).optional(),
  })
  .strict();

export type DeploymentReport = z.infer<typeof deploymentReportSchema>;
