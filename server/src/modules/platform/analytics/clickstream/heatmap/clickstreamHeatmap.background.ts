import { GraphQLError } from 'graphql';
import type { GraphQLContext } from '@context';
import { requireSimulator } from '@modules/platform/simulator/access/simulatorAccess.service';
import { SimulatorSessionModel } from '@modules/platform/simulator/sessions/simulatorSession.model';
import { simulatorStepsService } from '@modules/platform/simulator/sessions/simulatorSteps';
import type { ClickstreamActor } from '../access/clickstreamAccess';
import { recordClickstreamAudit } from '../audit/clickstreamAudit.recorder';
import { clickstreamBlobLink, deleteClickstreamBlob, saveClickstreamBlob } from '../storage/clickstreamBlobs';
import { HeatmapBackgroundModel } from './clickstreamHeatmap.model';

/**
 * Reference screenshots under heatmaps, taken from a STAGING simulator session
 * the person has open on the screen in question. Never a member's screen and
 * never production: the session must be a staging one, and the picture is
 * what a test account sees. Kept private; read through a ten-minute link.
 */

export async function captureBackground(
  ctx: GraphQLContext,
  actor: ClickstreamActor,
  input: { session_id: string; screen: string; platform: string; layout_key: string }
) {
  const simulatorActor = await requireSimulator(ctx, 'simulator.interact', 'captureClickstreamHeatmapBackground');
  const session = await SimulatorSessionModel.findById(input.session_id).select('environment width height').lean();
  if (!session) throw new GraphQLError('That simulator session does not exist.', { extensions: { code: 'NOT_FOUND' } });
  if (session.environment !== 'STAGING') {
    throw new GraphQLError('Backgrounds are taken from staging sessions only.', { extensions: { code: 'FORBIDDEN' } });
  }
  const image = await simulatorStepsService.screenshot(input.session_id, simulatorActor);
  const stored = await saveClickstreamBlob(`heatmap-${input.screen.replaceAll('/', '_')}.jpg`, image);
  const previous = await HeatmapBackgroundModel.findOneAndUpdate(
    { screen: input.screen, platform: input.platform, layout_key: input.layout_key },
    {
      $set: {
        file_path: stored.name,
        width: session.width,
        height: session.height,
        source: 'SIMULATOR',
        captured_by_id: actor.id,
        captured_at: new Date(),
      },
    },
    { upsert: true, new: false }
  ).lean();
  if (previous?.file_path && previous.file_path !== stored.name) await deleteClickstreamBlob(previous.file_path);
  await recordClickstreamAudit({ category: 'CONFIG', action: 'captureClickstreamHeatmapBackground', actor, scope: { screen: input.screen, layout_key: input.layout_key } });
  return backgroundOf(input.screen, input.platform, input.layout_key);
}

export async function backgroundOf(screen: string, platform: string | null | undefined, layoutKey: string) {
  const match: Record<string, unknown> = { screen, layout_key: layoutKey };
  if (platform) match.platform = platform;
  const row = await HeatmapBackgroundModel.findOne(match).sort({ captured_at: -1 }).lean();
  if (!row) return null;
  const link = await clickstreamBlobLink(row.file_path);
  return { url: link.url, expires_at: link.expiresAt.toISOString(), width: row.width, height: row.height, captured_at: row.captured_at.toISOString() };
}
