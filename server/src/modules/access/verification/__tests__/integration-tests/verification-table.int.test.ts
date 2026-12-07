import { Types } from 'mongoose';
import { verificationService } from '../../verification.service';
import { UserModel } from '@modules/access/user/user.model';

/** A user whose login email the app already verified (EMAIL → VERIFIED_BY_APP). */
async function seedVerifiedUser() {
  const _id = new Types.ObjectId();
  await UserModel.collection.insertOne({
    _id,
    auth: { email: `${_id.toString()}@duncit.com`, is_email_verified: true },
    profile: { first_name: 'Veri' },
  } as never);
  return String(_id);
}

describe('verificationService.tableForUser (userVerificationsTable) integration', () => {
  it('pages the computed verification rows with search, filters, sort and paging', async () => {
    const userId = await seedVerifiedUser();
    await verificationService.submit(userId, 'IDENTITY', 'https://cdn.duncit.com/id.png');
    await verificationService.submitAddress(userId, {
      line1: '1 MG Road',
      city: 'Delhi',
      state: 'DL',
      pincode: '110001',
    });

    // Plain envelope in the catalog order — every type, the numbers and the KYC ones too.
    const all = await verificationService.tableForUser(userId);
    expect(all.total).toBe(8);
    expect(all.rows.map((r) => r.type)).toEqual(['IDENTITY', 'ADDRESS', 'EMAIL', 'PHONE', 'WHATSAPP', 'AADHAAR', 'PAN', 'BANK_ACCOUNT']);
    expect(all.rows.map((r) => r.status)).toEqual([
      'PENDING',
      'PENDING',
      'VERIFIED_BY_APP',
      'NOT_SUBMITTED',
      'NOT_SUBMITTED',
      'NOT_SUBMITTED',
      'NOT_SUBMITTED',
      'NOT_SUBMITTED',
    ]);
    expect(all.page).toBe(1);
    expect(all.page_size).toBe(25);

    // Search spans type and status.
    const pendingSearch = await verificationService.tableForUser(userId, { search: 'pending' });
    expect(pendingSearch.rows.map((r) => r.type)).toEqual(['IDENTITY', 'ADDRESS']);
    expect(pendingSearch.total).toBe(2);
    const emailSearch = await verificationService.tableForUser(userId, { search: 'email' });
    expect(emailSearch.rows.map((r) => r.type)).toEqual(['EMAIL']);

    // Enum filters narrow.
    const address = await verificationService.tableForUser(userId, {
      filters: [{ field: 'type', op: 'eq', value: 'ADDRESS' }],
    });
    expect(address.rows.map((r) => r.type)).toEqual(['ADDRESS']);
    const pending = await verificationService.tableForUser(userId, {
      filters: [{ field: 'status', op: 'eq', value: 'PENDING' }],
    });
    expect(pending.total).toBe(2);

    // Allowlisted sort overrides the catalog order.
    const sorted = await verificationService.tableForUser(userId, {
      sort_by: 'type',
      sort_dir: 'asc',
    });
    expect(sorted.rows.map((r) => r.type)).toEqual(['AADHAAR', 'ADDRESS', 'BANK_ACCOUNT', 'EMAIL', 'IDENTITY', 'PAN', 'PHONE', 'WHATSAPP']);

    // Paging keeps total and reports the clamped page/page_size back.
    const page2 = await verificationService.tableForUser(userId, { page: 2, page_size: 1 });
    expect(page2.rows.map((r) => r.type)).toEqual(['ADDRESS']);
    expect(page2.total).toBe(8);
    expect(page2.page).toBe(2);
    expect(page2.page_size).toBe(1);

    // A review is reflected on the next page fetch.
    await verificationService.review('a'.repeat(24), userId, 'IDENTITY', 'APPROVED');
    const approved = await verificationService.tableForUser(userId, {
      filters: [{ field: 'status', op: 'eq', value: 'APPROVED' }],
    });
    expect(approved.rows.map((r) => r.type)).toEqual(['IDENTITY']);
  });

  it('refuses a verdict on a verification that was never submitted, and stores nothing', async () => {
    const userId = await seedVerifiedUser();
    await expect(
      verificationService.review('a'.repeat(24), userId, 'IDENTITY', 'APPROVED')
    ).rejects.toMatchObject({
      message: 'Nothing has been submitted for this verification yet',
      extensions: { code: 'NOT_FOUND' },
    });
    const rows = await verificationService.listForUser(userId);
    expect(rows.find((r) => r.type === 'IDENTITY')?.status).toBe('NOT_SUBMITTED');
  });
});
