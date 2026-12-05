import { MAX_TAKEOVER_HOURS } from '@modules/ai/automation/automation.model';
import { MAX_BOT_NUMBERS, MAX_TEST_NUMBERS } from '@modules/ai/automation/bot/bot.settings';
import { AISENSY_ACCOUNT_LIMIT } from '@modules/platform/aisensy/aisensy.accounts';
import type { FieldDocs } from '../field-docs';

/**
 * WhatsApp bots (Agents portal): the bots are automation flows on the WHATSAPP
 * channel, each run by one provider — AiSensy (Meta's API through AiSensy) or
 * OpenWA (a linked WhatsApp account, the same ones the CRM uses).
 */
const PROVIDER = 'AISENSY or OPENWA. A bot belongs to one and never changes it.';
const FLOW_ID = 'A bot id from ai_automation_flows (channel WHATSAPP).';
const NUMBER_KEY =
  'A number key from ai_whatsapp_bot_numbers for that provider: an AiSensy number ("default" is the Tech-portal one) or a linked OpenWA account.';
const AISENSY_KEY = 'An AiSensy number key from ai_aisensy_numbers. "default" is the Tech-portal number.';
const CONTACT = 'The person, as digits with the country code, e.g. 919876543210.';
const TABLE = 'Paging, search, sort and filters, as on the portal table.';

export const WHATSAPP_BOT_DOCS: FieldDocs = {
  'QUERY:whatsappBotNumbers': {
    summary: "A provider's numbers, whether each is ready, and the bots switched on for each.",
    args: { provider: PROVIDER },
  },
  'QUERY:aisensyNumbers': { summary: 'Every AiSensy number, the Tech-portal one first. Keys are never shown, only whether each is set.' },
  'QUERY:whatsappBotEventsTable': {
    summary: "A provider's bot log: each message routed or ignored (and why), each reply sent or refused, each takeover.",
    args: { provider: PROVIDER, query: TABLE },
  },
  'QUERY:whatsappBotSessionsTable': {
    summary: "A provider's sessions: one person talking with one bot on one number. The transcript is ai_automation_run.",
    args: { provider: PROVIDER, query: TABLE },
  },
  'QUERY:whatsappBotMcpCallsTable': {
    summary: 'MCP calls to the tools that build, run or connect WhatsApp bots, arguments redacted.',
    args: { query: TABLE },
  },
  'MUTATION:saveAisensyNumber': {
    summary: `Add an AiSensy number (up to ${AISENSY_ACCOUNT_LIMIT}) or rename one. Over MCP the keys are refused: a person enters them in Agents › AiSensy › Numbers.`,
    args: {
      input: 'The number: its name, and its AiSensy project id.',
      'input.key': `${AISENSY_KEY} Left out adds a number. The default number is edited in the Tech portal only.`,
      'input.label': 'What the team calls the number, e.g. "Sales".',
      'input.phone': 'The WhatsApp number as digits with the country code. Check number fills it from AiSensy.',
      'input.project_id': 'The 24-character id from the AiSensy dashboard URL.',
      'input.project_api_key': 'Never over MCP — refused. A person enters it in the portal.',
      'input.api_key': 'Never over MCP — refused. A person enters it in the portal.',
    },
  },
  'MUTATION:removeAisensyNumber': {
    summary: 'Remove an added AiSensy number. Bots on it stop answering there. The default number cannot be removed.',
    args: { key: AISENSY_KEY },
  },
  'MUTATION:checkAisensyNumber': {
    summary: 'Ask AiSensy for the number’s phone, name, quality, tier and wallet balance.',
    args: { key: AISENSY_KEY },
  },
  'MUTATION:setWhatsappBotNumbers': {
    summary: `Switch a bot on for exactly these numbers (up to ${MAX_BOT_NUMBERS}). An active bot left with none is paused.`,
    args: { flow_id: FLOW_ID, numbers: NUMBER_KEY, 'numbers[]': NUMBER_KEY },
  },
  'MUTATION:pauseWhatsappBotChat': {
    summary: 'Keep every bot quiet with one person at one number for some hours, so a person can talk. Answers when the pause ends.',
    args: {
      provider: PROVIDER,
      account_key: NUMBER_KEY,
      contact: CONTACT,
      hours: `How many hours: 1 to ${MAX_TAKEOVER_HOURS}; more is cut to ${MAX_TAKEOVER_HOURS}.`,
      reason: 'Why, for the bot log.',
    },
  },
  'MUTATION:releaseWhatsappBotChat': {
    summary: 'Hand a paused or taken-over chat back to the bots now.',
    args: { provider: PROVIDER, account_key: NUMBER_KEY, contact: CONTACT },
  },
  'QUERY:automationFlows': { args: { provider: 'WhatsApp only: AISENSY or OPENWA bots. Left out lists every WhatsApp flow.' } },
  'QUERY:automationOptions': {
    args: {
      provider: 'WhatsApp only: the provider whose steps and settings to list. Default AISENSY.',
      account_key: 'WhatsApp only: the number whose campaigns and webhook to show. Default the first.',
    },
  },
  'MUTATION:saveAutomationFlow': {
    args: {
      'input.provider': PROVIDER,
      'input.numbers': `The numbers to switch the bot on for, up to ${MAX_BOT_NUMBERS}. Left out keeps them.`,
      'input.numbers[]': NUMBER_KEY,
      'input.test_mode': 'Answer only the test numbers. Default false.',
      'input.test_numbers': `Up to ${MAX_TEST_NUMBERS} numbers the bot answers in test mode.`,
      'input.test_numbers[]': 'Digits with the country code, e.g. 919876543210.',
      'input.takeover_hours': {
        text: 'Hours a bot stays quiet after a person writes in the chat from the number. 0 never steps back. Default 4.',
        minimum: 0,
        maximum: MAX_TAKEOVER_HOURS,
      },
    },
  },
  'MUTATION:startAutomationTest': { args: { 'input.account_key': `${NUMBER_KEY} Left out is the bot's first number.` } },
  'MUTATION:startAutomationRun': { args: { account_key: `${NUMBER_KEY} Left out is the bot's first number.` } },
};
