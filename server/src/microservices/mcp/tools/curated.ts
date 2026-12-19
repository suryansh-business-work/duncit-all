import { auditToolsTool } from './meta/audit.tool';
import { callToolTool } from './meta/call.tool';
import { describeToolTool, listToolsTool, searchToolsTool } from './meta/catalog.tools';
import { selfTestTool } from './meta/self-test.tool';
import { myUsageTool } from './meta/usage.tool';
import { whoamiTool } from './meta/whoami.tool';
import { podPageTool } from './pods/pod-page.tool';
import { POD_MONEY_TOOLS } from './pods/pod-money.tools';
import { podTimingAuditTool } from './pods/pod-timing.tool';
import {
  checkLeadDuplicatesTool,
  getLeadQualityDetailsTool,
  getLeadQualitySettingsTool,
  searchCrmLeadsTool,
} from './crm/lead-search.tools';
import {
  addQualifiedLeadsTool,
  cancelLeadSearchJobTool,
  discoverExternalLeadsTool,
  getLeadSearchJobStatusTool,
  retryLeadSearchJobTool,
  saveLeadCandidatesTool,
} from './crm/lead-discovery.tools';
import { calculateLeadQualityScoreTool, recalculateLeadScoresTool, verifyLeadEvidenceTool } from './crm/lead-scoring.tools';
import { listCrmLeadsToMoveTool, moveCrmLeadsTool } from './crm/lead-move.tools';
import { getLeadVerificationDiagnosticsTool, getSocialProfileIntelligenceTool, previewLeadQualityRecalculationTool } from './crm/lead-intel.tools';
import { STRATEGIC_NEARBY_TOOLS } from './onboarding/strategic-nearby.tools';
import { STRATEGIC_READ_TOOLS } from './onboarding/strategic-read.tools';
import { STRATEGIC_RESEARCH_TOOLS } from './onboarding/strategic-research.tools';
import { getSocialPostMediaTool, getSocialPostsMediaBatchTool } from './marketing/social-media.tools';
import { getSocialVideoFramesTool } from './marketing/social-frames.tool';
import { mobileReleaseReadinessTool } from './tech/mobile-release.tool';
import { runtimeErrorDetailsTool, runtimeHealthTool } from './tech/runtime-health.tools';
import { statusHistoryTool, statusIncidentsTool, statusSummaryTool } from './tech/status-page.tools';
import { simulatorScreenshotTool } from './simulator/screenshot.tool';
import { uploadFileTool } from './uploads/upload-file.tool';
import { downloadFileTool } from './uploads/download-file.tool';
import { OPENWA_CAPABILITY_TOOLS } from './openwa/capability.tools';
import { OPENWA_REGISTRY_TOOLS } from './openwa/registry.tools';
import { AISENSY_CATALOG_TOOLS } from './aisensy/aisensy.catalog.tools';
import { AISENSY_MESSAGE_TOOLS } from './aisensy/aisensy.messages.tools';
import { AISENSY_OPS_TOOLS } from './aisensy/aisensy.ops.tools';
import type { CuratedTool } from './tool.types';

/** Every hand-written tool. The rest of the catalog is derived from the API (catalog/build.ts). */
export const CURATED_TOOLS: readonly CuratedTool[] = [
  whoamiTool,
  listToolsTool,
  searchToolsTool,
  describeToolTool,
  auditToolsTool,
  callToolTool,
  myUsageTool,
  selfTestTool,
  podTimingAuditTool,
  // A pod's details page as mWeb and the app show it, the past state included.
  podPageTool,
  // A pod’s money in the five rows its screens show, one tool per screen (all read-only).
  ...POD_MONEY_TOOLS,
  // CRM lead quality & research (PRD 31): search, discover, verify, score, de-duplicate, queue, add.
  searchCrmLeadsTool,
  discoverExternalLeadsTool,
  verifyLeadEvidenceTool,
  calculateLeadQualityScoreTool,
  checkLeadDuplicatesTool,
  getLeadQualityDetailsTool,
  saveLeadCandidatesTool,
  addQualifiedLeadsTool,
  recalculateLeadScoresTool,
  getLeadSearchJobStatusTool,
  cancelLeadSearchJobTool,
  retryLeadSearchJobTool,
  getLeadQualitySettingsTool,
  // CRM leads filed under the wrong type: CRM › Tools › Move leads.
  listCrmLeadsToMoveTool,
  moveCrmLeadsTool,
  // Lead Quality V2: Social Intelligence and verification diagnostics (all read-only).
  getSocialProfileIntelligenceTool,
  getLeadVerificationDiagnosticsTool,
  previewLeadQualityRecalculationTool,
  // Onboarding › Strategic Onboarding: nearby mapping from the CRM, partners and Google Maps (no AI).
  ...STRATEGIC_NEARBY_TOOLS,
  // Onboarding › External Lead Discovery: research, results, scores, contacts and CRM sync.
  ...STRATEGIC_READ_TOOLS,
  ...STRATEGIC_RESEARCH_TOOLS,
  // Marketing › Social: the posts' actual pictures and video stills, as native MCP images.
  getSocialPostMediaTool,
  getSocialPostsMediaBatchTool,
  getSocialVideoFramesTool,
  // Tech › Mobile Applications: what can be released now, and what stops the rest (read-only).
  mobileReleaseReadinessTool,
  // Tech › Runtime Health: errors, crashes, failing pages and API calls, deploys (read-only).
  runtimeHealthTool,
  runtimeErrorDetailsTool,
  // The public status page: live state and uptime per app, one app's probe history, and its incidents (read-only).
  statusSummaryTool,
  statusHistoryTool,
  statusIncidentsTool,
  // Tech › App Web Simulator: what an open session shows, as a picture.
  simulatorScreenshotTool,
  // Uploads: one file from this chat, a link or base64, into the store the person chose.
  uploadFileTool,
  // A console download (invoice, ticket, payslip, statement, label…) as a private 10-minute link.
  downloadFileTool,
  // Tech › OpenWA: the capability registry, coverage, gaps and what is not offered (read-only)…
  ...OPENWA_REGISTRY_TOOLS,
  // …and one tool per gateway capability Duncit runs, generated from the registry.
  ...OPENWA_CAPABILITY_TOOLS,
  // Communications › WhatsApp › AiSensy: delivery tracking, templates and campaigns, webhook health, billing.
  ...AISENSY_MESSAGE_TOOLS,
  ...AISENSY_CATALOG_TOOLS,
  ...AISENSY_OPS_TOOLS,
];
