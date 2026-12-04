/**
 * The OpenAI model catalogue over MCP: every operation the consoles have is a
 * tool with its arguments explained, the changes that cost money wait for a
 * yes, each console's connector lists exactly what its screens use, and a
 * person gets no further than the same person does in the console.
 */
import { Kind, visit } from 'graphql';
import { resolvers, typeDefsByModule } from '@modules/index';
import { getCatalog, registerCatalogSource } from '../../catalog/catalog';
import type { JsonSchema } from '../../catalog/json-schema';
import { isListedOn, refusalFor } from '../../catalog/visibility';
import { GATEWAY_ENDPOINT } from '../../mcp.constants';
import { INTEL_MODELS_RULE, instructionsFor, OPENAI_MODELS_RULE } from '../../server/mcp.server';
import { findPrompt } from '../../server/prompts';
import type { GraphQLTool } from '../../tools/tool.types';
import { READ_WRITE, settings } from './fixtures';

registerCatalogSource({ typeDefsByModule, resolvers });
const tools = new Map(getCatalog().tools.flatMap((tool) => (tool.source === 'graphql' ? [[tool.name, tool] as const] : [])));

function tool(name: string): GraphQLTool {
  const found = tools.get(name);
  if (!found) throw new Error(`no tool ${name}`);
  return found;
}

const READS = ['ai_open_ai_model_catalog', 'ai_open_ai_models_table', 'ai_open_ai_model_options'];
const CHARGED = ['ai_set_open_ai_default_model', 'ai_set_open_ai_model_effort', 'ai_set_open_ai_model_enabled'];
const WRITES = [...CHARGED, 'ai_sync_open_ai_models', 'ai_update_open_ai_model_limits'];

/** The schema at a path: `input.model`. */
function argOf(name: string, path: string): JsonSchema {
  let at: JsonSchema | undefined = tool(name).inputSchema;
  for (const step of path.split('.')) at = at?.properties?.[step];
  if (!at) throw new Error(`${name} has no ${path}`);
  return at;
}

/** Every field the tool reads back. */
function selected(name: string): Set<string> {
  const fields = new Set<string>();
  visit(tool(name).document, { [Kind.FIELD]: { enter: (node) => void fields.add(node.name.value) } });
  return fields;
}

describe('the tools', () => {
  it.each(READS)('%s only reads', (name) => {
    expect(tool(name)).toMatchObject({ kind: 'QUERY', risk: 'READ', confirm: false, category: 'ai' });
  });

  it.each(CHARGED)('%s changes what OpenAI bills, so it waits for a yes and a reason', (name) => {
    expect(tool(name)).toMatchObject({ kind: 'MUTATION', confirm: true, category: 'ai' });
    expect(tool(name).inputSchema.required).toEqual(expect.arrayContaining(['model', 'mcp_reason', 'mcp_confirm']));
  });

  it('says a sync goes outside Duncit, and that it changes no choice', () => {
    expect(tool('ai_sync_open_ai_models')).toMatchObject({ outward: true, confirm: false });
    expect(tool('ai_sync_open_ai_models').description).toContain('Switches, efforts and defaults are never changed by it.');
  });

  it.each([...READS, ...WRITES])('%s explains itself and every argument it takes', (name) => {
    expect(tool(name).description).not.toMatch(/^\[[^\]]+\] [A-Z][a-z ]+ ai [a-z ]+\. Runs/);
    const undescribed = Object.entries(tool(name).inputSchema.properties ?? {}).filter(([key, schema]) => key !== 'input' && !schema.description);
    expect(undescribed).toEqual([]);
  });

  it('lists the kinds as a choice and says what each one is', () => {
    for (const name of ['ai_open_ai_model_options', 'ai_set_open_ai_default_model']) {
      const kind = argOf(name, 'kind');
      expect(kind.enum).toEqual(['CHAT', 'VISION', 'REASONING', 'EMBEDDING', 'TRANSCRIPTION', 'SPEECH', 'IMAGE', 'OTHER']);
      for (const meaning of ['reads images', 'deep thinking', 'voice to text', 'text to voice']) expect(kind.description).toContain(meaning);
    }
    expect(tool('ai_set_open_ai_default_model').description).toContain('IMAGE and OTHER have no default');
  });

  it('says what a model, an effort and the cost marks may be', () => {
    expect(argOf('ai_set_open_ai_model_effort', 'effort').description).toContain("One of that model's own efforts");
    expect(argOf('ai_set_open_ai_model_enabled', 'model').description).toContain('exactly as openAiModelsTable lists it');
    for (const field of ['high_input_per_1m', 'high_output_per_1m', 'shutdown_warn_days']) {
      expect(argOf('ai_update_open_ai_model_limits', `input.${field}`).description).toBeTruthy();
    }
    expect(tool('ai_set_open_ai_model_enabled').description).toContain('run on the default of their kind');
    expect(tool('ai_upsert_open_ai_model_price').description).toContain('Live prices from OpenAI never replace a typed rate');
  });

  it('reads back what a recommendation needs: prices, efforts, warnings, the token limits and the closing date', () => {
    for (const name of ['ai_open_ai_models_table', 'ai_open_ai_model_options']) {
      expect([...selected(name)]).toEqual(
        expect.arrayContaining(['input_per_1m', 'output_per_1m', 'efforts', 'default_effort', 'warnings', 'shutdown_date', 'successor', 'high_cost', 'times_default', 'context_tokens', 'max_output_tokens']),
      );
    }
    expect([...selected('ai_open_ai_model_catalog')]).toEqual(expect.arrayContaining(['defaults', 'runs_on', 'sync_error', 'source_errors', 'price_synced_at']));
  });

  it('keeps the old list working and says what replaced it', () => {
    expect(tool('ai_intel_open_ai_models').description).toContain('openAiModelOptions');
  });
});

describe('every place that takes a model', () => {
  it.each([
    ['ai_create_ai_prompt', 'input.target_model'],
    ['ai_update_ai_prompt', 'input.target_model'],
    ['ai_update_ask_duncit_model_settings', 'input.default_model'],
    ['ai_update_ask_duncit_model_settings', 'input.evaluator_model'],
    ['ai_update_ask_duncit_model_settings', 'input.transcription_model'],
    ['ai_update_ask_duncit_model_settings', 'input.speech_model'],
  ])('%s: %s says that empty follows the Tech portal default', (name, path) => {
    expect(argOf(name, path).description).toContain('Empty follows the Tech portal default');
  });

  it('Duncit Intel: the model and effort of a question come from its own list', () => {
    for (const path of ['input.model', 'input.effort', 'input.environment', 'input.sources', 'input.message', 'input.conversation_id', 'input.regenerate', 'input.edit_message_id', 'input.attachment_ids']) {
      expect(argOf('ai_intel_send', path).description).toBeTruthy();
    }
    expect(argOf('ai_intel_send', 'input.model').description).toContain('intelBootstrap.models');
    expect(argOf('ai_intel_update_conversation', 'patch.effort').description).toContain("that model's own details.efforts");
    expect([...selected('ai_intel_bootstrap')]).toEqual(expect.arrayContaining(['models', 'default_model', 'deep_think_model', 'details', 'efforts']));
  });

  it('Duncit Intel: settings are replaced by section, with a yes', () => {
    const update = tool('ai_intel_update_settings');
    expect(update.confirm).toBe(true);
    for (const path of ['section', 'value', 'revision']) expect(argOf(update.name, path).description).toBeTruthy();
    expect(update.description).toContain('offers every chat model switched on in the Tech portal');
  });
});

describe('where they are listed', () => {
  it('Tech has all of them, Intel and CRM only the options their pickers use, and no other console any', () => {
    const on = (connector: string) => [...READS, ...WRITES].filter((name) => isListedOn(tool(name), connector));
    expect(on('tech')).toEqual([...READS, ...WRITES]);
    expect(on('ai')).toEqual([...READS, ...WRITES]);
    expect(on('intel')).toEqual(['ai_open_ai_model_options']);
    // The CRM's AI Call dialog picks a chat model from the ones Tech switched on.
    expect(on('crm')).toEqual(['ai_open_ai_model_options']);
    for (const connector of ['finance', 'marketing', 'app', 'partners']) expect(on(connector)).toEqual([]);
  });
});

describe('who may use them', () => {
  const viewer = (roles: string[], scopes: string[] = READ_WRITE) => ({
    user: { id: '64b7f0c2a1e4c9d3f0a1b2c9', email: 'someone@duncit.test', roles },
    scopes,
    settings: settings(),
  });

  it('shows none of them to a member, and only the options to somebody from Intel', () => {
    for (const name of [...READS, ...WRITES]) expect(refusalFor(tool(name), viewer(['USER', 'MCP_USER']))).toBe('NO_PORTAL_ACCESS');
    for (const name of [...READS.slice(0, 2), ...WRITES]) expect(refusalFor(tool(name), viewer(['INTEL_MANAGER']))).toBe('NO_PORTAL_ACCESS');
    expect(refusalFor(tool('ai_open_ai_model_options'), viewer(['INTEL_MANAGER']))).toBeNull();
  });

  it('never lets a read-only connection change a model', () => {
    for (const name of WRITES) expect(refusalFor(tool(name), viewer(['SUPER_ADMIN'], ['mcp:read']))).toBe('READ_ONLY_CONNECTION');
    for (const name of READS) expect(refusalFor(tool(name), viewer(['SUPER_ADMIN'], ['mcp:read']))).toBeNull();
  });
});

describe('what an agent is told', () => {
  it('picks from the options, follows the default when none is named, and reports closing dates', () => {
    expect(OPENAI_MODELS_RULE).toContain('leave it empty to follow the default of its kind');
    expect(OPENAI_MODELS_RULE).toContain('one the model itself lists in efforts');
    expect(OPENAI_MODELS_RULE).toContain('name its successor');
  });

  it('on Intel, asks before a costly model or effort and never saves part of a section', () => {
    for (const endpoint of [GATEWAY_ENDPOINT, 'intel']) expect(instructionsFor(endpoint)).toContain(INTEL_MODELS_RULE);
    for (const endpoint of ['tech', 'ai', 'marketing']) expect(instructionsFor(endpoint)).not.toContain(INTEL_MODELS_RULE);
    expect(INTEL_MODELS_RULE).toContain('tell the user it costs more and wait for a yes');
    expect(INTEL_MODELS_RULE).toContain('replaces a whole section');
  });

  it('reviews the models with one prompt, which changes nothing without a yes', () => {
    const prompt = findPrompt('review_openai_models');
    expect(prompt?.tools.filter((name) => !tools.has(name))).toEqual([]);
    const all = prompt?.render({}) ?? '';
    expect(all).toContain('Review the OpenAI models Duncit runs on.');
    expect(all).toContain('Change nothing yet.');
    expect(all).toContain('Use only prices the tools returned');
    expect(prompt?.render({ kind: ' VISION\n' })).toContain('only for VISION.');
  });
});
