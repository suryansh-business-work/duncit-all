import { WHATSAPP_LIMITS as LIMITS } from '@modules/crm/marketing/campaigns/campaign.limits';
import type { ArgDoc, FieldDocs } from '../field-docs';
import { CAMPAIGN_ID, audienceArgs, nameArgs, scheduleArgs } from './campaigns.docs';

/** Marketing › Campaigns › WhatsApp: the message, the wallet and the rates. */

const BILL_DAYS: ArgDoc = { text: `How many days of AiSensy's bills to read, ${LIMITS.bills.min} to ${LIMITS.bills.max}. Default ${LIMITS.bills.usual}.`, minimum: LIMITS.bills.min, maximum: LIMITS.bills.max };
const rate = (kind: string): ArgDoc => ({ text: `What one ${kind} message costs, before the fee and the tax.`, minimum: 0, maximum: LIMITS.rateMax });

export const CAMPAIGN_WHATSAPP_DOCS: FieldDocs = {
  'QUERY:whatsappWallet': {
    summary: "Marketing: what is left in the AiSensy wallet, the number's quality, whether it is low, and the messaging limit: daily_limit is unique recipients per rolling 24h, shared across the business portfolio. When daily_limit_state is not LIMITED there is no number to give: say UNLIMITED, NOT_SET or UNKNOWN, and never read one out of tier. error says why when it could not be read.",
    args: { fresh: 'Read it again now instead of the last minute’s answer.' },
  },
  'QUERY:whatsappEstimate': {
    summary: 'Marketing: what sending a number of messages of one AiSensy campaign would cost (rate, fee, tax, total) against the wallet, and whether it is over the daily limit. Show it before launching.',
    args: {
      wa_campaign_name: 'The AiSensy campaign, by its name in communications_aisensy_campaigns.',
      messages: { text: 'How many messages: the reachable count of marketing_campaign_audience_check.', minimum: 0 },
    },
  },
  'QUERY:whatsappRates': { summary: 'Marketing: what each kind of WhatsApp message costs in Duncit’s settings, the fee and tax on top, the weekly limit, and how they were learned.' },
  'QUERY:whatsappObservedRates': { summary: 'Marketing: what AiSensy really billed each kind of message lately: messages, spent and per message. Nothing is changed.', args: { days: BILL_DAYS } },

  'MUTATION:saveWhatsappCampaign': {
    summary: 'Marketing: save a WhatsApp campaign. With schedule DRAFT nothing is sent or paid for; NOW starts it and LATER books it, so only on a yes, with the estimate and the wallet shown.',
    args: {
      input: 'The whole campaign. One left out is not kept from before.',
      ...nameArgs,
      ...audienceArgs('input.audience', 'LIST, ALL_USERS, PEOPLE or NUMBERS, and who is left out. Check it first with marketing_campaign_audience_check.'),
      'input.wa_campaign_name': { text: 'The AiSensy campaign, by its name in communications_aisensy_campaigns. To start, it has to be Live there and its template approved by Meta.', maxLength: LIMITS.campaignNameMax },
      'input.template_params': `The template's variables in order: exactly as many as it has, at most ${LIMITS.params}. Text, or {{first_name}}, {{last_name}}, {{full_name}}, {{city}}, {{state}}, {{area}}, {{record_name}} with nothing else between the braces but a fallback for somebody with none, as {{first_name|there}}; with no fallback they are left out, since WhatsApp takes no empty value. Ask the user what a fallback says. A link in one becomes each person's own tracked link.`,
      'input.include_unnamed': 'Send to people with no name on record too, filed under their number; left out or false, they are not written to. Only when the user asks for it, with named, unnamed and fallbacks of marketing_campaign_audience_check shown for the same value.',
      'input.media': 'The header file, when the template needs one; the AiSensy campaign’s own file otherwise.',
      'input.buttons': 'One for each button of the template whose link ends in a variable.',
      'input.buttons[].index': { text: "The button's place on the template, from 0.", minimum: 0, maximum: LIMITS.buttonIndexMax },
      'input.buttons[].value': { text: 'What fills the variable, for a button that is not Duncit’s own.', maxLength: LIMITS.buttonValueMax },
      'input.buttons[].url': 'The page it opens, for a button whose template link starts with marketing_whatsapp_tracked_base: each person then gets a link of their own. Leave it out for any other button.',
      'input.repeat_every_days': { text: 'Days between runs, for LIST only; 0 sends once. Nobody gets it twice.', minimum: 0, maximum: LIMITS.repeatDaysMax },
      'input.ignore_quiet': 'Send inside the quiet hours of Campaign Settings too. Only when the user asks for it.',
      ...scheduleArgs('input.schedule'),
    },
  },
  'MUTATION:sendWhatsappCampaignTest': {
    summary: 'Marketing: send one WhatsApp message to one number to see it first, with sample names. It really is sent and paid for; nothing is tracked and no campaign starts. Only to a number the user gave for it.',
    args: {
      input: 'The message as marketing_save_whatsapp_campaign takes it, and where it goes.',
      'input.wa_campaign_name': { text: 'The AiSensy campaign, by its name in communications_aisensy_campaigns. It has to be Live there and its template approved by Meta.', maxLength: LIMITS.campaignNameMax },
      'input.template_params': `The template's variables in order: exactly as many as it has, at most ${LIMITS.params}. Text, or {{first_name}} and the others, which are filled with a sample; {{first_name|there}} has a fallback.`,
      'input.as_unnamed': 'Fill it as for somebody with no name on record, to see what the fallbacks say. Each name in it then needs one.',
      'input.media': 'The header file, when the template needs one; the AiSensy campaign’s own file otherwise.',
      'input.buttons': 'One for each button of the template whose link ends in a variable.',
      'input.buttons[].index': { text: "The button's place on the template, from 0.", minimum: 0, maximum: LIMITS.buttonIndexMax },
      'input.buttons[].value': { text: 'What fills the variable, for a button that is not Duncit’s own.', maxLength: LIMITS.buttonValueMax },
      'input.buttons[].url': 'The page it opens, for a button whose template link starts with marketing_whatsapp_tracked_base.',
      'input.to': 'The one number it goes to.',
      'input.to.name': 'Who it goes to, as AiSensy files it.',
      'input.to.extension': 'The country code, such as 91.',
      'input.to.number': 'The number, without its country code.',
    },
  },
  'MUTATION:updateWhatsappRates': {
    summary: 'Marketing: change what WhatsApp messages cost from now on. Past campaigns keep what they cost.',
    args: {
      input: 'Only the rates to change: one left out keeps its value.',
      'input.marketing_per_msg': rate('marketing'),
      'input.utility_per_msg': rate('utility'),
      'input.authentication_per_msg': rate('authentication'),
      'input.service_per_msg': rate('service'),
      'input.platform_fee_per_msg': { text: 'Charged on top of every paid message.', minimum: 0, maximum: LIMITS.rateMax },
      'input.tax_percent': { text: 'Added to an estimate, in percent.', minimum: 0, maximum: LIMITS.taxMax },
      'input.currency_symbol': { text: 'The sign in front of every amount, such as ₹.', minLength: 1, maxLength: LIMITS.currencyMax },
      'input.marketing_weekly_cap': { text: 'The most marketing messages one number may get in 7 days; 0 is no limit.', minimum: 0, maximum: LIMITS.weeklyCapMax },
    },
  },
  'MUTATION:applyObservedWhatsappRates': {
    summary: 'Marketing: set the rates to what AiSensy really billed lately. Show marketing_whatsapp_observed_rates first. A kind nothing was sent of keeps its rate; the fee becomes 0, since the bill holds it.',
    args: { days: BILL_DAYS },
  },
  'MUTATION:syncWhatsappCampaign': { summary: 'Marketing: read from AiSensy now who a WhatsApp campaign was delivered to, read by and answered by. Nothing is sent.', args: { id: CAMPAIGN_ID } },
};
