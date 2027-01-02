import { logs } from '@observability/log';
import { getUrlConfigs } from '@config/url-configs';
import { EmailClaimModel } from '@modules/content/emailLog/emailClaim.model';
import { notificationService } from '@modules/engagement/notification/notification.service';
import { EcommBrandModel } from '@modules/venues/ecommBrand/ecommBrand.model';
import { emailTranslationVars, recipientLocale } from '@services/email/email-i18n';
import { sendEmail } from '@services/email/email.service';
import { loadNotifyRecipients, recipientName } from '@services/notify/notify.recipients';
import { trimTrailingSlash } from '@utils/url';
import type { IPodShopReturn } from './podShopReturn.model';

/**
 * Tell the brand a buyer has asked to send its goods back: in the Notification
 * Center (with its push) and by email. A return waits on the brand's decision,
 * and brands only found one by opening the Partners console.
 *
 * Claimed per return, so it goes out once. Never throws: the return is already
 * saved. Failures are logged by the error's name alone, as a mail error can
 * quote the address it was sent to.
 */
export async function notifyBrandOfReturnRequest(ret: IPodShopReturn): Promise<void> {
  const failed = (action: string) => (error: unknown) => {
    logs.server.warn('podShopReturn', action, { return_no: ret.return_no, error_name: (error as Error).name });
  };
  try {
    // A return of goods with no brand is decided by the Products team alone.
    const brand = await EcommBrandModel.findById(ret.brand_ids[0]).select('owner_user_id').lean();
    if (!brand) return;
    const ownerId = String(brand.owner_user_id);
    const [users, { partnersUrl }] = await Promise.all([loadNotifyRecipients([ownerId]), getUrlConfigs()]);
    const user = users.get(ownerId);
    if (!user) return;

    const key = `POD_SHOP_RETURN_REQUESTED|${String(ret._id)}`;
    const claim = await EmailClaimModel.updateOne({ key }, { $setOnInsert: { key } }, { upsert: true });
    if (claim.upsertedCount === 0) return;

    const email = user.auth?.email ?? '';
    const url = `${trimTrailingSlash(partnersUrl)}/ecomm-brand/returns`;
    const words = await emailTranslationVars(await recipientLocale(email));
    const say = (name: string) =>
      words[`t:email.ecommReturnRequested.${name}`]
        .replace('{order_no}', ret.order_no)
        .replace('{return_no}', ret.return_no);

    await notificationService
      .create({
        scope: 'USER',
        target_user_ids: [ownerId],
        title: say('pushTitle'),
        body: say('pushBody'),
        link_url: url,
        silent: false,
      })
      .catch(failed('brandInApp'));

    if (!email) return;
    await sendEmail({
      to: email,
      subject: `Return ${ret.return_no} needs your decision`,
      template: 'ecomm-return-requested',
      category: 'transactional',
      vars: {
        name: recipientName(user),
        return_no: ret.return_no,
        order_no: ret.order_no,
        items: ret.items.map((item) => `${item.qty} x ${item.name}`).join(', '),
        reason: ret.reason,
        returns_url: url,
      },
    });
  } catch (error) {
    failed('brandNotify')(error);
  }
}
