import { getGstRegistration } from '@modules/finance/finance/gstRegistration';
import { isFeatureEnabled } from '@modules/platform/settings/featureFlag.gate';
import { logs } from '@observability/log';
import { validate } from '@utils/validate';
import { PLAN_LOG, VENUE_PLANS, VENUE_PLAN_DEFAULT_PRICES, planAdds, planFeatures, type PaidVenuePlanKey } from './venuePlan.constants';
import { VenuePlanPriceModel } from './venuePlan.model';
import { planPriceSchema } from './venuePlan.validator';

/** What each plan costs a year now: a Super Admin's price, else the default. */
async function prices(): Promise<Record<PaidVenuePlanKey, number>> {
  const saved = await VenuePlanPriceModel.find().lean();
  return { ...VENUE_PLAN_DEFAULT_PRICES, ...Object.fromEntries(saved.map((row) => [row.plan, row.annual_price_paise])) };
}

/** The plan features Duncit has switched on for everyone. */
async function switchedOn(): Promise<string[]> {
  const features = planFeatures('AI_SMART_PLUS');
  const states = await Promise.all(features.map((flag) => isFeatureEnabled(flag)));
  return features.filter((_flag, index) => states[index]);
}

/** A paid plan sells once something it adds works: nobody pays for a year of features that are still off. */
const sells = (plan: PaidVenuePlanKey, on: readonly string[]) => planAdds(plan).some((flag) => on.includes(flag));

export const venuePlanPrices = {
  async onSale(plan: PaidVenuePlanKey): Promise<boolean> {
    return sells(plan, await switchedOn());
  },

  async of(plan: PaidVenuePlanKey): Promise<number> {
    return (await prices())[plan];
  },

  /** The price list every surface shows, Free first. */
  async list() {
    const [byPlan, gst, on] = await Promise.all([prices(), getGstRegistration(), switchedOn()]);
    return VENUE_PLANS.map((plan) => ({
      plan,
      annual_price_paise: plan === 'FREE' ? 0 : byPlan[plan],
      gst_pct: gst.effective_gst_pct,
      features: planFeatures(plan),
      live_features: planFeatures(plan).filter((flag) => on.includes(flag)),
      on_sale: plan === 'FREE' || sells(plan, on),
    }));
  },

  async update(input: unknown, actorId: string) {
    const values = await validate(planPriceSchema, input);
    const before = await this.of(values.plan as PaidVenuePlanKey);
    await VenuePlanPriceModel.updateOne(
      { plan: values.plan },
      { $set: { annual_price_paise: values.annual_price_paise, updated_by_id: actorId } },
      { upsert: true, runValidators: true }
    );
    logs.server.info(PLAN_LOG, 'price', { actorId, plan: values.plan, beforePaise: before, afterPaise: values.annual_price_paise });
    return this.list();
  },
};
