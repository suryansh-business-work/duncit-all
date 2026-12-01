import { META_CONFIRM, META_REASON } from '../mcp.constants';
import { DATA_RULE, lines, promptValue, type McpPrompt } from './prompt-kit';

/** How an agent builds and runs Duncit Workflows: it draws and proposes, a person decides what runs and what is approved. */
export const WORKFLOWS_RULE =
  'Workflows (workflows.duncit.com) do repeated Duncit work by themselves. To build one: read workflows_workflow_node_kinds (the step kinds, their settings and exits, how values refer to earlier steps), find each Duncit tool with workflows_workflow_tools and read its arguments with workflows_workflow_tool, look for a start in workflows_workflow_templates, then workflows_create_workflow with the whole graph, or a draft plus workflows_add_workflow_node one step at a time. Every save answers with issues: fix each ERROR before telling the user it is ready, and say what the WARNINGs mean. Draw it yourself; workflows_generate_workflow, workflows_revise_workflow and workflows_improve_workflow use Duncit’s own AI and cost tokens, so only after the user says yes. Ask for what varies as inputs, put an approval step before anything that reaches people, spends money or removes something, and use AI decision or AI agent steps where a choice is needed. Try it with workflows_run_workflow mode TEST (it reads for real and changes nothing), show the user the steps from workflows_workflow_run, and run it LIVE, schedule it, or set it ACTIVE only after they say yes. Follow a run with workflows_workflow_run until it ends; report each failed step with its message and never call a run successful when it has no_output. Only a person in the console approves what a run asks, trusts a step or changes the safety settings: send them to the Approvals page. Before workflows_revert_workflow_run show workflows_workflow_run_revert_plan and say which changes have no way back. Record what the user says about an AI decision with workflows_review_workflow_decision; a lesson in it is told to the next decisions. Never invent ids, results, ratings or lessons.';

/** Ready-made prompts: build a workflow from words, look into a failed run, make one better. */
export const WORKFLOW_PROMPTS: readonly McpPrompt[] = [
  {
    name: 'build_workflow',
    title: 'Build a workflow',
    description: 'Draws a Duncit workflow from what you describe, checks it, tries it without changing anything and saves it.',
    arguments: [{ name: 'job', description: 'What the workflow should do. Leave empty to be asked.' }],
    tools: ['workflows_workflow_node_kinds', 'workflows_workflow_tools', 'workflows_workflow_tool', 'workflows_create_workflow', 'workflows_save_workflow_graph', 'workflows_update_workflow_node', 'workflows_run_workflow', 'workflows_workflow_run', 'workflows_create_workflow_schedule'],
    render: (args) => {
      const job = promptValue(args.job);
      return lines(
        job ? `Build a Duncit workflow that does this: "${job}".` : 'Build a Duncit workflow. Ask me what it should do.',
        '1. Read workflows_workflow_node_kinds.',
        '2. Find every Duncit tool it needs with workflows_workflow_tools and read each one’s arguments with workflows_workflow_tool. When no tool does a part, tell me.',
        '3. Show me the steps in order, what each one changes, what it asks me for and where it waits for an approval. Ask me about anything you would have to guess.',
        `4. After I agree, save it with workflows_create_workflow and its graph, with ${META_REASON}. Fix every issue of level ERROR with workflows_save_workflow_graph or workflows_update_workflow_node.`,
        `5. Ask whether to try it. After I say yes, call workflows_run_workflow with mode TEST, ${META_REASON} and ${META_CONFIRM}: true, follow it with workflows_workflow_run and show me each step with its result.`,
        '6. Ask whether it should run by itself and when. Only after I say yes, set it ACTIVE and add the schedule.',
        DATA_RULE
      );
    },
  },
  {
    name: 'why_did_workflow_fail',
    title: 'Why did a workflow fail?',
    description: 'Looks into a failed or empty run, says what went wrong and offers the way on.',
    arguments: [{ name: 'workflow', description: 'The workflow’s name. Leave empty for the newest failure.' }],
    tools: ['workflows_workflow_runs_table', 'workflows_workflow_run', 'workflows_workflow_run_step', 'workflows_update_workflow_node', 'workflows_retry_workflow_run'],
    render: (args) => {
      const workflow = promptValue(args.workflow);
      return lines(
        workflow ? `Find the newest failed run of the workflow "${workflow}" in workflows_workflow_runs_table.` : 'Find the newest failed run in workflows_workflow_runs_table (status FAILED).',
        '1. Read it with workflows_workflow_run and the failed step with workflows_workflow_run_step.',
        '2. Tell me which step failed, its message, what it was given and what earlier steps answered.',
        '3. Say what would fix it. Change a step with workflows_update_workflow_node only after I agree.',
        `4. Ask whether to carry the run on. Only after I say yes, call workflows_retry_workflow_run with ${META_REASON} and ${META_CONFIRM}: true. A step that says INTERRUPTED may already have happened: check the data first and tell me.`,
        DATA_RULE
      );
    },
  },
  {
    name: 'improve_workflow',
    title: 'Make a workflow better',
    description: 'Goes through how a workflow really ran, the decisions people corrected and the ratings, and suggests changes.',
    arguments: [{ name: 'workflow', description: 'The workflow’s name. Leave empty to be asked.' }],
    tools: ['workflows_workflows_table', 'workflows_workflow', 'workflows_workflow_insights', 'workflows_workflow_node_stats', 'workflows_workflow_decisions_table', 'workflows_update_workflow_node', 'workflows_review_workflow_decision'],
    render: (args) => {
      const workflow = promptValue(args.workflow);
      return lines(
        workflow ? `Review the workflow "${workflow}" (find it in workflows_workflows_table).` : 'List the workflows with workflows_workflows_table and ask me which one to review.',
        '1. Read workflows_workflow, workflows_workflow_insights and workflows_workflow_node_stats.',
        '2. Read its decisions with workflows_workflow_decisions_table and list the ones nobody reviewed. Ask me which were wrong and what should have been done, and record exactly what I say with workflows_review_workflow_decision.',
        '3. Suggest changes, each resting on a figure or a failure you read. A figure that is null was not measured.',
        '4. Make only the changes I pick, one at a time.',
        DATA_RULE
      );
    },
  },
];
