import { z } from 'zod';

export const runScenarioSchema = (messages: { scenarioRequired: string }) => z.object({ scenario_id: z.string().min(1, messages.scenarioRequired), record: z.boolean() });

export type RunScenarioValues = z.infer<ReturnType<typeof runScenarioSchema>>;

export const BLANK_RUN: RunScenarioValues = { scenario_id: '', record: false };
