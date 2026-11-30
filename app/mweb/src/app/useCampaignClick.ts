import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { CAMPAIGN_PARAM, reportAppCampaign, reportKeptClicks } from '../lib/app-campaign';

/**
 * Somebody arrived through a campaign's push. Once they are signed in the
 * campaign is told its link was followed, and the address goes back to what it
 * is for. Signed out, it waits: sign-in hands them back to the same address.
 */
export function useCampaignClick(isAuthed: boolean) {
  const { key, pathname, search, hash, state } = useLocation();
  const navigate = useNavigate();
  const told = useRef<string | null>(null);

  useEffect(() => {
    if (isAuthed) reportKeptClicks();
  }, [isAuthed]);

  useEffect(() => {
    const params = new URLSearchParams(search);
    const campaignId = params.get(CAMPAIGN_PARAM);
    // StrictMode runs an effect twice: one arrival is told once.
    if (!isAuthed || !campaignId || told.current === key) return;
    told.current = key;
    reportAppCampaign({ channel: 'NOTIFICATION', campaignId, kind: 'CLICKED' });
    params.delete(CAMPAIGN_PARAM);
    navigate({ pathname, search: params.toString(), hash }, { replace: true, state });
  }, [isAuthed, key, pathname, search, hash, state, navigate]);
}
