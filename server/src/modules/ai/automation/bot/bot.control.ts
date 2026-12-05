import { GraphQLError } from 'graphql';
import mongoose from 'mongoose';
import { AutomationFlowModel, type IAutomationFlow } from '../automation.model';
import { botIssues, botSettings } from './bot.settings';

const notFound = () => new GraphQLError('Bot not found', { extensions: { code: 'NOT_FOUND' } });
const badInput = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });

/**
 * Switch a bot on for exactly these numbers — the Numbers page's toggle and the
 * MCP tool behind "run this bot on that number". The numbers are checked the
 * same way a full save checks them, and an ACTIVE bot left on no number is
 * paused rather than left active with nowhere to answer.
 */
export async function setBotNumbers(flowId: string, numbers: string[], actor: string): Promise<IAutomationFlow> {
  if (!mongoose.isValidObjectId(flowId)) throw notFound();
  const doc = await AutomationFlowModel.findById(flowId);
  if (!doc) throw notFound();
  if (doc.channel !== 'WHATSAPP') throw badInput('Only a WhatsApp bot runs on numbers');
  const settings = await botSettings({ numbers }, doc);
  doc.numbers = settings.numbers;
  if (doc.status === 'ACTIVE' && botIssues(doc).length) doc.status = 'PAUSED';
  doc.updated_by = actor;
  return doc.save();
}
