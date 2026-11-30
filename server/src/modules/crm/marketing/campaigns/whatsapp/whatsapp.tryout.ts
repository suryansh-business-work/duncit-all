import { Types } from 'mongoose';
import { isWhatsappDestination } from '@utils/phone';
import { destinationFor, fillParams, manualUsers, type ManualContact } from '../../waCampaign.recipients';
import { waCampaignService } from '../../waCampaign.service';
import { bad } from '../campaign.input';
import { DAY_MS } from '../campaign.types';
import { LinkCodeModel, linkTable, personalButtons, personalParams } from './whatsapp.links';
import { assertReady, parseMessage, type WhatsappMessageInput } from './whatsapp.service';

/** Sending one message to one number, to see it before anybody else does. */

export interface WhatsappTestInput extends WhatsappMessageInput {
  to: ManualContact;
}

/** Where a tried-out message's links are filed: they open their pages, and no campaign counts them. */
const TRYOUT = 'tryout';
const KEPT_FOR_MS = 30 * DAY_MS;

/** Whoever the variables are filled for: a test has no audience to read them from. */
const SAMPLE = { profile: { first_name: 'Asha', last_name: 'Rao', city: 'Pune', state: 'Maharashtra' } };

/** The message exactly as a campaign would send it, held to the same rules. It is paid for like any other; nothing is tracked or started. */
export async function sendWhatsappTest(input: WhatsappTestInput): Promise<boolean> {
  const message = parseMessage(input);
  const resolved = await assertReady(message);
  const [person] = manualUsers([input.to]);
  const destination = destinationFor(person);
  if (!isWhatsappDestination(destination)) throw bad('Type a WhatsApp number with its country code', 'to');
  const user_name = input.to.name.trim();
  if (!user_name) throw bad('Say who the test goes to', 'to');

  await LinkCodeModel.deleteMany({ campaign_id: TRYOUT, created_at: { $lt: new Date(Date.now() - KEPT_FOR_MS) } });
  const { params } = fillParams(message.template_params, SAMPLE);
  const tried = { campaign_id: TRYOUT, buttons: message.buttons, tracked_links: linkTable(params, message.buttons, resolved.template) };
  const somebody = new Types.ObjectId();
  const [template_params, buttons] = [await personalParams(tried, somebody, params), await personalButtons(tried, somebody)];
  await waCampaignService.testSend({ wa_campaign_name: message.wa_campaign_name, destination, user_name, template_params, media: message.media, buttons });
  return true;
}
