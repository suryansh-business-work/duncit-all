import type { SearchProvider, SearchRow } from '../globalSearch.types';
import { clip, detail, isoDay as day, line, pick, seg, str, words } from './helpers';

/**
 * Global search providers for the HR, Employee, Targets, Tech, Tests, Logs, AI,
 * Uploads, Localization, Workflows, Agents, Developers and Website consoles.
 * Every `table` is a read those consoles already run, so the resolver's own
 * role and scope checks decide what each person finds. Paths are the routes in
 * each portal's App.tsx / routes.tsx.
 *
 * Left out on purpose: Tech environment values, secrets and credentials; salary,
 * bank, PAN and ID numbers, tokens and message bodies are never selected.
 * Engagement and Analytics own no record list, Duncit Intel's lists need an id,
 * and the AI prompt library, AI features and app builds have no argument-free
 * `<name>Table` read. Job posts are left out: jobPostsTable rows carry their id
 * inside `post`, and a hit needs a top-level `id`.
 */

/** A nested object field, {} when it is missing or not an object. */
const sub = (row: SearchRow, field: string): SearchRow => {
  const value = row[field];
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as SearchRow) : {};
};

const flag = (value: unknown, on: string, off: string): string => (value === true ? on : off);

type ProviderSpec = Omit<SearchProvider, 'key'> & { keywords: readonly string[] };

/** The provider with its key made from the portal and the entity: `<portal>.<entityKey>`. */
const provider = (spec: ProviderSpec): SearchProvider => ({ ...spec, key: `${spec.portal}.${spec.entityKey}` });

/** Where each website content type lists its entries (portals/website-app/src/App.tsx). */
const WEBSITE_CONTENT_PATH: Readonly<Record<string, string>> = {
  NEWSROOM: '/newsroom',
  BLOG: '/blog',
  SOLUTIONS: '/solutions',
  CAREERS: '/careers',
};

const HR_PROVIDERS: readonly SearchProvider[] = [
  provider({
    portal: 'hr',
    entityKey: 'hrEmployee',
    entityLabel: 'Employee',
    table: 'hrEmployeesTable',
    select: 'id employee_code status full_name job { job_title department }',
    title: (row) => pick(row, 'full_name'),
    subtitle: (row) => line(row.employee_code, sub(row, 'job').job_title, sub(row, 'job').department, words(row.status)),
    path: (row) => detail('/employees', row.id),
    keywords: ['employee', 'staff', 'team member', 'worker', 'hr record', 'employee code', 'department', 'designation'],
  }),
  provider({
    portal: 'hr',
    entityKey: 'hrLeaveRequest',
    entityLabel: 'Leave request',
    table: 'hrLeaveRequestsTable',
    select: 'id employee_name employee_code leave_type_name start_date end_date status',
    title: (row) => pick(row, 'employee_name'),
    subtitle: (row) => line(row.leave_type_name, `${day(row.start_date)} to ${day(row.end_date)}`, words(row.status)),
    path: () => '/leave',
    keywords: ['leave', 'leave request', 'time off', 'vacation', 'sick leave', 'holiday request', 'absence'],
  }),
  provider({
    portal: 'hr',
    entityKey: 'hrPayrollRun',
    entityLabel: 'Payroll run',
    table: 'hrPayrollRunsTable',
    select: 'id month status',
    title: (row) => (str(row.month) ? `Payroll ${str(row.month)}` : null),
    subtitle: (row) => line(words(row.status)),
    path: (row) => detail('/payroll', row.id),
    keywords: ['payroll', 'payroll run', 'salary run', 'pay run', 'monthly payroll', 'payslips'],
  }),
  provider({
    portal: 'hr',
    entityKey: 'hrBankChangeRequest',
    entityLabel: 'Bank change request',
    table: 'hrBankChangeRequestsTable',
    select: 'id employee_name employee_code status created_at',
    title: (row) => pick(row, 'employee_name'),
    subtitle: (row) => line(row.employee_code, words(row.status), day(row.created_at)),
    path: () => '/bank-requests',
    keywords: ['bank request', 'bank change', 'salary account change', 'bank account request'],
  }),
];

const EMPLOYEE_PROVIDERS: readonly SearchProvider[] = [
  provider({
    portal: 'employee',
    entityKey: 'myLeaveRequest',
    entityLabel: 'My leave',
    table: 'myLeaveRequestsTable',
    select: 'id leave_type_name start_date end_date status',
    title: (row) => line(row.leave_type_name, `${day(row.start_date)} to ${day(row.end_date)}`),
    subtitle: (row) => line(words(row.status)),
    path: () => '/leave',
    keywords: ['my leave', 'leave', 'time off', 'vacation', 'sick leave', 'leave status'],
  }),
  provider({
    portal: 'employee',
    entityKey: 'myTarget',
    entityLabel: 'My target',
    table: 'myEmployeeTargetsTable',
    select: 'id month status',
    title: (row) => (str(row.month) ? `Target ${str(row.month)}` : null),
    subtitle: (row) => line(words(row.status)),
    path: (row) => detail('/targets', row.id),
    keywords: ['my target', 'monthly target', 'goals', 'my goals', 'target report'],
  }),
];

const TARGETS_PROVIDERS: readonly SearchProvider[] = [
  provider({
    portal: 'targets',
    entityKey: 'employeeTarget',
    entityLabel: 'Employee target',
    table: 'employeeTargetsTable',
    select: 'id month status goal_count employee { name }',
    title: (row) => line(sub(row, 'employee').name, row.month),
    subtitle: (row) => line(words(row.status), str(row.goal_count) ? `${str(row.goal_count)} goals` : ''),
    path: () => '/employee-targets',
    keywords: ['target', 'employee target', 'monthly target', 'goals', 'target review', 'kpi'],
  }),
  provider({
    portal: 'targets',
    entityKey: 'growthCalculation',
    entityLabel: 'Growth calculation',
    table: 'growthCalculationsTable',
    select: 'id title description',
    title: (row) => pick(row, 'title'),
    subtitle: (row) => clip(str(row.description), 80) || null,
    path: () => '/growth-calculator',
    keywords: ['growth calculator', 'growth calculation', 'growth plan', 'projection', 'planning assumptions'],
  }),
];

const TECH_PROVIDERS: readonly SearchProvider[] = [
  provider({
    portal: 'tech',
    entityKey: 'featureFlag',
    entityLabel: 'Feature flag',
    table: 'featureFlagsTable',
    select: 'id key name enabled',
    title: (row) => pick(row, 'name', 'key'),
    subtitle: (row) => line(row.key, flag(row.enabled, 'on', 'off')),
    path: () => '/feature-flags',
    keywords: ['feature flag', 'flag', 'toggle', 'switch', 'rollout', 'feature switch'],
  }),
  provider({
    portal: 'tech',
    entityKey: 'rateLimitRule',
    entityLabel: 'Rate limit rule',
    table: 'rateLimitRulesTable',
    select: 'id name app surface mode enabled',
    title: (row) => pick(row, 'name'),
    subtitle: (row) => line(row.surface, row.app, words(row.mode), flag(row.enabled, 'enabled', 'disabled')),
    path: () => '/rate-limiting/rules',
    keywords: ['rate limit', 'rate limiting', 'throttle', 'rate limit rule', 'request limit', 'blocked requests'],
  }),
];

const TESTS_PROVIDERS: readonly SearchProvider[] = [
  provider({
    portal: 'tests',
    entityKey: 'manualTestCase',
    entityLabel: 'Manual test case',
    table: 'manualTestCasesTable',
    select: 'id key title type priority environment',
    title: (row) => line(row.key, clip(str(row.title), 70)),
    subtitle: (row) => line(words(row.type), words(row.priority), words(row.environment)),
    path: (row) => (str(row.key) ? `/manual/cases/${seg(row.key)}` : null),
    keywords: ['manual test', 'test case', 'qa case', 'qa', 'test card', 'manual testing'],
  }),
  provider({
    portal: 'tests',
    entityKey: 'bug',
    entityLabel: 'Bug',
    table: 'bugsTable',
    select: 'id title error_name page source occurrence_count last_seen_at',
    title: (row) => clip(str(row.title) || str(row.error_name)) || null,
    subtitle: (row) => line(row.source, row.page, str(row.occurrence_count) ? `${str(row.occurrence_count)} times` : '', day(row.last_seen_at)),
    path: (row) => detail('/telemetry/bugs', row.id),
    keywords: ['bug', 'error group', 'crash', 'exception', 'error', 'grouped error', 'issue'],
  }),
  provider({
    portal: 'tests',
    entityKey: 'e2eFlow',
    entityLabel: 'E2E flow',
    table: 'e2eFlowsTable',
    select: 'id name description sub_flow_count',
    title: (row) => pick(row, 'name'),
    subtitle: (row) => line(str(row.sub_flow_count) ? `${str(row.sub_flow_count)} sub flows` : '', clip(str(row.description), 70)),
    path: (row) => detail('/e2e/flows', row.id),
    keywords: ['e2e', 'end to end', 'flow', 'cypress', 'test flow', 'e2e flow', 'automated test'],
  }),
];

const LOGS_PROVIDERS: readonly SearchProvider[] = [
  provider({
    portal: 'logs',
    entityKey: 'telemetryLog',
    entityLabel: 'Log',
    table: 'telemetryLogsTable',
    select: 'id level source page component created_at error { name message }',
    title: (row) => clip(str(sub(row, 'error').message) || str(sub(row, 'error').name) || str(row.component)) || null,
    subtitle: (row) => line(words(row.level), row.source, row.page, day(row.created_at)),
    path: (row) => detail('/telemetry/log', row.id),
    keywords: ['log', 'error log', 'telemetry', 'client log', 'warning', 'stack trace', 'app error'],
  }),
];

const AI_PROVIDERS: readonly SearchProvider[] = [
  provider({
    portal: 'ai',
    entityKey: 'askDuncitKnowledge',
    entityLabel: 'Ask Duncit knowledge',
    table: 'askDuncitKnowledgeTable',
    select: 'id title kind status locale',
    title: (row) => pick(row, 'title'),
    subtitle: (row) => line(words(row.kind), words(row.status), row.locale),
    path: () => '/ask-duncit/knowledge',
    keywords: ['ask duncit', 'knowledge', 'knowledge article', 'sop', 'faq article', 'assistant knowledge'],
  }),
  provider({
    portal: 'ai',
    entityKey: 'aiLimitRequest',
    entityLabel: 'AI limit request',
    table: 'aiLimitRequestsTable',
    select: 'id user_name app_name scope status created_at',
    title: (row) => pick(row, 'user_name'),
    subtitle: (row) => line(row.app_name, words(row.scope), words(row.status), day(row.created_at)),
    path: () => '/limits/requests',
    keywords: ['ai limit', 'ai usage request', 'ai budget', 'more ai usage', 'limit request', 'ai quota'],
  }),
];

const UPLOADS_PROVIDERS: readonly SearchProvider[] = [
  provider({
    portal: 'uploads',
    entityKey: 'uploadedFile',
    entityLabel: 'Uploaded file',
    table: 'uploadedFilesTable',
    select: 'id file_name folder kind status store',
    title: (row) => pick(row, 'file_name'),
    subtitle: (row) => line(words(row.kind), row.folder, words(row.store), words(row.status) === 'deleted' ? 'deleted' : ''),
    path: () => '/files',
    keywords: ['file', 'upload', 'uploaded file', 'image', 'video', 'document', 'media', 'attachment'],
  }),
];

const LOCALIZATION_PROVIDERS: readonly SearchProvider[] = [
  provider({
    portal: 'localization',
    entityKey: 'translation',
    entityLabel: 'Translation key',
    table: 'translationsTable',
    select: 'id key surface page description',
    title: (row) => pick(row, 'key'),
    subtitle: (row) => line(row.surface, row.page, clip(str(row.description), 70)),
    path: () => '/translations',
    keywords: ['translation', 'localization', 'localisation', 'translation key', 'copy', 'text', 'label', 'language'],
  }),
];

const WORKFLOWS_PROVIDERS: readonly SearchProvider[] = [
  provider({
    portal: 'workflows',
    entityKey: 'workflow',
    entityLabel: 'Workflow',
    table: 'workflowsTable',
    select: 'id name status last_status run_count',
    title: (row) => pick(row, 'name'),
    subtitle: (row) => line(words(row.status), str(row.run_count) ? `${str(row.run_count)} runs` : '', words(row.last_status)),
    path: (row) => detail('/workflows', row.id),
    keywords: ['workflow', 'automation', 'flow', 'ai workflow', 'workflow builder', 'automated task'],
  }),
  provider({
    portal: 'workflows',
    entityKey: 'workflowRun',
    entityLabel: 'Workflow run',
    table: 'workflowRunsTable',
    select: 'id workflow_name status mode trigger created_at',
    title: (row) => pick(row, 'workflow_name'),
    subtitle: (row) => line(words(row.status), words(row.mode), words(row.trigger), day(row.created_at)),
    path: (row) => detail('/runs', row.id),
    keywords: ['workflow run', 'run', 'execution', 'workflow execution', 'failed run', 'run history'],
  }),
  provider({
    portal: 'workflows',
    entityKey: 'workflowSchedule',
    entityLabel: 'Workflow schedule',
    table: 'workflowSchedulesTable',
    select: 'id name workflow_name cron enabled',
    title: (row) => pick(row, 'name', 'workflow_name'),
    subtitle: (row) => line(row.workflow_name, row.cron, flag(row.enabled, 'enabled', 'paused')),
    path: () => '/scheduler',
    keywords: ['schedule', 'scheduler', 'cron', 'scheduled job', 'background job', 'recurring', 'workflow schedule'],
  }),
];

const DEVELOPERS_PROVIDERS: readonly SearchProvider[] = [
  provider({
    portal: 'developers',
    entityKey: 'apiKey',
    entityLabel: 'API key',
    table: 'myApiKeysTable',
    select: 'id name revoked_at last_used_at',
    title: (row) => pick(row, 'name'),
    subtitle: (row) => line(str(row.revoked_at) ? 'revoked' : 'active', day(row.last_used_at) ? `used ${day(row.last_used_at)}` : 'never used'),
    path: () => '/keys',
    keywords: ['api key', 'developer key', 'key', 'api access', 'integration key', 'developer'],
  }),
];

const WEBSITE_PROVIDERS: readonly SearchProvider[] = [
  provider({
    portal: 'website-app',
    entityKey: 'jobApplication',
    entityLabel: 'Job application',
    table: 'jobApplicationsTable',
    select: 'id name role_title status created_at',
    title: (row) => pick(row, 'name'),
    subtitle: (row) => line(row.role_title, words(row.status), day(row.created_at)),
    path: () => '/job-applications',
    keywords: ['job application', 'applicant', 'candidate', 'application', 'applied', 'resume', 'cv'],
  }),
  provider({
    portal: 'website-app',
    entityKey: 'websiteContent',
    entityLabel: 'Website page',
    table: 'websiteContentTable',
    select: 'id title type category is_published',
    title: (row) => pick(row, 'title'),
    subtitle: (row) => line(words(row.type), row.category, flag(row.is_published, 'published', 'draft')),
    path: (row) => WEBSITE_CONTENT_PATH[str(row.type)] ?? null,
    keywords: ['website', 'blog', 'blog post', 'newsroom', 'press', 'solution', 'website page', 'article'],
  }),
];

export const PLATFORM_SEARCH_PROVIDERS: readonly SearchProvider[] = [
  ...HR_PROVIDERS,
  ...EMPLOYEE_PROVIDERS,
  ...TARGETS_PROVIDERS,
  ...TECH_PROVIDERS,
  ...TESTS_PROVIDERS,
  ...LOGS_PROVIDERS,
  ...AI_PROVIDERS,
  ...UPLOADS_PROVIDERS,
  ...LOCALIZATION_PROVIDERS,
  ...WORKFLOWS_PROVIDERS,
  ...DEVELOPERS_PROVIDERS,
  ...WEBSITE_PROVIDERS,
];
