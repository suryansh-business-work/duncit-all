/**
 * Who watches a staff-only Learning: the staff of its portal, the Learning
 * console's seat and the platform admins — never a member or a partner.
 */
import { canWatch, canWatchStaffPortal, isStaffLearningPortal, staffPortalsFor, STAFF_LEARNING_PORTALS } from '../../tutorial.audience';

describe('the staff portals', () => {
  it('are the seven consoles staff videos are filed under', () => {
    expect(STAFF_LEARNING_PORTALS).toEqual(['crm', 'finance', 'support', 'marketing', 'onboarding', 'admin', 'partners']);
    expect(isStaffLearningPortal('crm')).toBe(true);
    expect(isStaffLearningPortal('mweb')).toBe(false);
    expect(isStaffLearningPortal('')).toBe(false);
  });
});

describe('canWatchStaffPortal', () => {
  it('opens a portal to the people who sign in to its console', () => {
    expect(canWatchStaffPortal('crm', ['CRM_MANAGER'])).toBe(true);
    expect(canWatchStaffPortal('finance', ['FINANCE_USER'])).toBe(true);
    expect(canWatchStaffPortal('support', ['SUPPORT_USER'])).toBe(true);
    expect(canWatchStaffPortal('marketing', ['MARKETING_EDITOR'])).toBe(true);
    expect(canWatchStaffPortal('admin', ['CITY_ADMIN'])).toBe(true);
    expect(canWatchStaffPortal('crm', ['FINANCE_MANAGER'])).toBe(false);
  });

  it('opens every portal to a super admin and a Learning manager', () => {
    for (const portal of STAFF_LEARNING_PORTALS) {
      expect(canWatchStaffPortal(portal, ['SUPER_ADMIN'])).toBe(true);
      expect(canWatchStaffPortal(portal, ['LEARNING_MANAGER'])).toBe(true);
    }
  });

  it('gives the Partners app training to the staff who onboard and run partners, never to a partner', () => {
    expect(canWatchStaffPortal('partners', ['ONBOARDING_MANAGER'])).toBe(true);
    expect(canWatchStaffPortal('partners', ['ALL_VENUES_ACCESS'])).toBe(true);
    expect(canWatchStaffPortal('partners', ['ALL_HOSTS_ACCESS'])).toBe(true);
    expect(canWatchStaffPortal('partners', ['VENUE_OWNER', 'HOST', 'CLUB_ADMIN', 'ECOMM_MANAGER'])).toBe(false);
    expect(canWatchStaffPortal('partners', ['USER'])).toBe(false);
  });

  it('fails closed for no portal, an unknown one and no roles', () => {
    expect(canWatchStaffPortal(null, ['SUPER_ADMIN'])).toBe(false);
    expect(canWatchStaffPortal(undefined, ['SUPER_ADMIN'])).toBe(false);
    expect(canWatchStaffPortal('mweb', ['SUPER_ADMIN'])).toBe(false);
    expect(canWatchStaffPortal('crm', [])).toBe(false);
  });
});

describe('staffPortalsFor', () => {
  it('lists the portals a person may watch, in list order', () => {
    expect(staffPortalsFor(['CRM_MANAGER'])).toEqual(['crm']);
    expect(staffPortalsFor(['ONBOARDING_MANAGER'])).toEqual(['onboarding', 'partners']);
    expect(staffPortalsFor(['LEARNING_MANAGER'])).toEqual([...STAFF_LEARNING_PORTALS]);
    expect(staffPortalsFor(['USER', 'HOST'])).toEqual([]);
  });
});

describe('canWatch', () => {
  it('lets anyone watch a member video, a row saved before the field included', () => {
    expect(canWatch({ audience: 'PUBLIC', portal: null }, [])).toBe(true);
    expect(canWatch({}, [])).toBe(true);
    expect(canWatch({ audience: null }, [])).toBe(true);
  });

  it('lets only its portal staff watch a staff-only video', () => {
    expect(canWatch({ audience: 'STAFF', portal: 'crm' }, ['CRM_MANAGER'])).toBe(true);
    expect(canWatch({ audience: 'STAFF', portal: 'crm' }, ['USER'])).toBe(false);
    expect(canWatch({ audience: 'STAFF', portal: null }, ['SUPER_ADMIN'])).toBe(false);
  });
});
