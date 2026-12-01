import { CampaignHistory } from '@duncit/campaign-history';
import { userCampaignSource } from './queries';

/** Every marketing campaign an account was part of, on every channel, and what they did with each. */
export default function UserCampaignsSection({ userId }: Readonly<{ userId: string }>) {
  return <CampaignHistory source={userCampaignSource(userId)} />;
}
