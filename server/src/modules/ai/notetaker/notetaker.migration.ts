/**
 * Settings saved before the notetaker signed in: audio deleted at once and a
 * five-minute wait alone were the defaults then. A value still at its old
 * default moves to the new one; anything Tech chose stays. Runs once:
 * `no_show_minutes` exists from then on.
 */
import { NotetakerSettingsModel } from './notetakerSettings.model';

export async function migrateNotetakerDefaults(): Promise<{ settings: number }> {
  const moved = (field: string, from: number, to: number) => ({ $cond: [{ $eq: [`$values.${field}`, from] }, to, `$values.${field}`] });
  const result = await NotetakerSettingsModel.collection.updateMany({ 'values.enabled': { $exists: true }, 'values.no_show_minutes': { $exists: false } }, [
    { $set: { 'values.audio_retention_hours': moved('audio_retention_hours', 0, 720), 'values.alone_minutes': moved('alone_minutes', 5, 3), 'values.no_show_minutes': 15 } },
  ]);
  return { settings: result.modifiedCount };
}
