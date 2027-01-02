import { makeContext } from '../../../../../../test/harness';
import { policyResolvers } from '../../policy.resolver';
import { policyService } from '../../policy.service';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Types } from 'mongoose';
import { PolicyModel } from '../../policy.model';
import { POLICY_REWORDINGS } from '../../policy.wording';
import { PolicyAcceptanceModel } from '@modules/content/policyAcceptance/policyAcceptance.model';
import { policyAcceptanceService } from '@modules/content/policyAcceptance/policyAcceptance.service';

/** The wording live on duncit.com on 27 December 2026, before the correction. */
const before = (slug: string) =>
  readFileSync(join(__dirname, '../fixtures', `${slug}.before.html`), 'utf8').replaceAll('\r\n', '\n');

describe('policyService integration', () => {
  it('creates, fetches by id and slug, and normalises the slug', async () => {
    const created = await policyService.create(null, { title: 'Privacy Policy', slug: 'Privacy Policy' });
    expect(created.slug).toBe('privacy-policy');

    expect((await policyService.getById(created.id))?.title).toBe('Privacy Policy');
    expect((await policyService.getBySlug('privacy-policy'))?.id).toBe(created.id);
  });

  it('prevents duplicate slugs', async () => {
    await policyService.create(null, { title: 'Terms', slug: 'terms' });
    await expect(policyService.create(null, { title: 'Terms 2', slug: 'terms' })).rejects.toThrow(/already exists/i);
  });

  it('filters by active flag and search, and lists public only when active', async () => {
    await policyService.create(null, { title: 'Active', slug: 'active', is_active: true });
    await policyService.create(null, { title: 'Hidden', slug: 'hidden', is_active: false });

    expect(await policyService.list({ is_active: false })).toHaveLength(1);
    expect(await policyService.list({ search: 'active' })).toHaveLength(1);
    expect(await policyService.publicList()).toHaveLength(1);
  });

  it('updates a policy, and archives it instead of deleting it', async () => {
    const p = await policyService.create(null, { title: 'Refund', slug: 'refund' });
    const updated = await policyService.update(null, p.id, { title: 'Refund Policy', is_active: false });
    expect(updated.title).toBe('Refund Policy');
    expect(updated.is_active).toBe(false);

    expect(await policyService.remove(p.id)).toBe(true);
    expect(await policyService.list()).toEqual([]);
    expect((await policyService.table()).total).toBe(0);
    expect((await policyService.stats()).total).toBe(0);
    expect(await policyService.getBySlug('refund')).toBeNull();

    // The record and its wording are still there for the acceptance log.
    const kept = await PolicyModel.findById(p.id);
    expect(kept?.archived_at).toBeInstanceOf(Date);
    expect((await policyService.versions(p.id)).map((v) => v.slug)).toContain('refund');

    // It cannot be removed twice or edited, and its address is free again.
    expect(await policyService.remove(p.id)).toBe(false);
    await expect(policyService.update(null, p.id, { title: 'Back' })).rejects.toThrow(/was removed/);
    expect((await policyService.create(null, { title: 'Refund', slug: 'refund' })).slug).toBe('refund');
  });

  it('serves the policiesTable page with search, filter, sort and paging', async () => {
    await policyService.create(null, { title: 'Privacy', slug: 'privacy', sort_order: 2 });
    await policyService.create(null, { title: 'Terms', slug: 'terms', sort_order: 1 });
    await policyService.create(null, { title: 'Refunds', slug: 'refunds', sort_order: 3, is_active: false });

    // Plain envelope with the default sort (sort_order asc, like the list) and clamp defaults.
    const all = await policyService.table();
    expect(all.total).toBe(3);
    expect(all.rows.map((p) => p.slug)).toEqual(['terms', 'privacy', 'refunds']);
    expect(all.page).toBe(1);
    expect(all.page_size).toBe(25);

    // Search spans title and slug.
    const searched = await policyService.table({ search: 'priv' });
    expect(searched.rows.map((p) => p.slug)).toEqual(['privacy']);
    expect(searched.total).toBe(1);

    // Boolean filter narrows.
    const active = await policyService.table({ filters: [{ field: 'is_active', op: 'is_true' }] });
    expect(active.rows.map((p) => p.slug)).toEqual(['terms', 'privacy']);

    // Allowlisted sort + paging keep total and report the clamps back.
    const byTitle = await policyService.table({ sort_by: 'title', sort_dir: 'asc' });
    expect(byTitle.rows.map((p) => p.title)).toEqual(['Privacy', 'Refunds', 'Terms']);

    const page2 = await policyService.table({ page: 2, page_size: 1 });
    expect(page2.rows.map((p) => p.slug)).toEqual(['privacy']);
    expect(page2.total).toBe(3);
    expect(page2.page).toBe(2);
    expect(page2.page_size).toBe(1);
  });

  it('seeds default policies idempotently', async () => {
    await policyService.seedDefaults();
    await policyService.seedDefaults();
    expect(await PolicyModel.countDocuments({ slug: 'backout-terms' })).toBe(1);
  });

  it('lets only Legal remove a policy, and records who did', async () => {
    const p = await policyService.create(null, { title: 'Offer', slug: 'offer' });
    const args = { policy_doc_id: p.id };
    expect(() => policyResolvers.Mutation.deletePolicy({}, args, makeContext({}))).toThrow();
    const legal = makeContext({ roles: ['LEGAL_MANAGER'] });
    expect(await policyResolvers.Mutation.deletePolicy({}, args, legal)).toBe(true);
    expect(String((await PolicyModel.findById(p.id))?.updated_by)).toBe(legal.user?.id);
  });

  it('keeps an accepted wording when the history passes its cap', async () => {
    const p = await policyService.create(null, { title: 'Terms', slug: 'terms', content: 'wording 0' });
    const user = new Types.ObjectId().toString();
    await policyAcceptanceService.accept(user, [p.id], 'MWEB');
    for (let n = 1; n <= 52; n += 1) await policyService.update(null, p.id, { content: `wording ${n}` });

    const words = (await policyService.versions(p.id)).map((v) => v.content);
    expect(words).toHaveLength(51);
    expect(words).toContain('wording 0');
    expect(words).not.toContain('wording 1');
    expect(words).toContain('wording 3');
    expect(await PolicyAcceptanceModel.countDocuments({ policy_id: p.id })).toBe(1);
  });

  describe('applyRewordings', () => {
    const seedLive = () =>
      Promise.all(
        POLICY_REWORDINGS.map(({ slug }) =>
          policyService.create(null, { title: slug, slug, content: before(slug) })
        )
      );

    it('replaces the live wording once, keeps the old one, and asks for acceptance again', async () => {
      const created = await seedLive();
      const user = new Types.ObjectId().toString();
      await policyAcceptanceService.accept(user, created.map((p) => p.id), 'MWEB');
      expect(await policyAcceptanceService.pending(user)).toEqual([]);

      const { reworded } = await policyService.applyRewordings();
      expect(reworded).toEqual(POLICY_REWORDINGS.map((r) => r.slug));
      expect(await policyAcceptanceService.pending(user)).toHaveLength(created.length);

      const terms = await policyService.getBySlug('terms-and-conditions');
      expect(terms?.content).toContain('at least 18 years old');
      expect(terms?.content).not.toMatch(/16 years|All purchases are final|Gurgaon|specifically waive/);
      expect(terms?.content).toContain('https://duncit.com/grievance');
      expect(terms?.version_count).toBe(2);

      const refund = await policyService.getBySlug('refund-cancellation-policy');
      expect(refund?.content).not.toMatch(/\d+%|7–10|Copyright Policy/);

      const data = await policyService.getBySlug('data-policy');
      expect(data?.content).toContain('within 48 hours and resolve them within 15 days');

      // The next start changes nothing.
      expect(await policyService.applyRewordings()).toEqual({ reworded: [] });
      expect((await policyService.getBySlug('terms-and-conditions'))?.version_count).toBe(2);
    });

    it('adds rented items and food orders to the earlier correction already stored', async () => {
      const stored = readFileSync(join(__dirname, '../fixtures', 'refund-cancellation-policy.2026-12-27.html'), 'utf8');
      await policyService.create(null, { title: 'Refunds', slug: 'refund-cancellation-policy', content: stored });

      expect(await policyService.applyRewordings()).toEqual({ reworded: ['refund-cancellation-policy'] });
      const refund = await policyService.getBySlug('refund-cancellation-policy');
      expect(refund?.content).toContain('Items you rent with a booking');
      expect(refund?.content).toContain('Food you order at a venue');
      expect(refund?.content).toContain('You cannot cancel an order once you have paid.');
      expect(refund?.content).not.toMatch(/\d+%/);
      expect(refund?.version_count).toBe(2);
      expect(await policyService.applyRewordings()).toEqual({ reworded: [] });
    });

    it('leaves a policy Legal has edited, and one that does not exist, alone', async () => {
      await policyService.create(null, { title: 'Terms', slug: 'terms-and-conditions', content: '<p>Ours</p>' });
      expect(await policyService.applyRewordings()).toEqual({ reworded: [] });
      expect((await policyService.getBySlug('terms-and-conditions'))?.content).toBe('<p>Ours</p>');
    });

    it('changes nothing when a passage cannot be found', async () => {
      await policyService.create(null, { title: 'X', slug: 'x', content: 'one two' });
      const from = createHash('sha256').update('one two').digest('hex');
      const result = await policyService.applyRewordings([{ slug: 'x', from, to: [['three', '3']] }]);
      expect(result).toEqual({ reworded: [] });
      expect((await policyService.getBySlug('x'))?.version_count).toBe(1);
    });
  });
});
