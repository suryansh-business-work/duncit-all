import { ACCESS_DENIED } from '../../support/ui-staff';
import {
  adminRaw,
  cityAdminSeat,
  expectError,
  releaseAdminRoles,
  signInAdmin,
  type AdminSeat,
} from '../../support/ui-admin-2';

/**
 * Admin › Upload Settings, as a City Admin. The settings pages moved to the
 * Uploads console (uploads.duncit.com/settings/portals | mobile | mweb); the old
 * admin addresses stay so a bookmark still leads somewhere, and each one now
 * shows a "moved" card linking to the same page there. The server's gate did
 * not move with the UI: every admin role still reads the settings and a City
 * Admin's write is still refused — sending the values already stored, so even
 * a wrong gate would change nothing on staging.
 */

interface SurfaceSettings {
  surface: string;
  max_image_mb: number;
  max_video_mb: number;
  ai_image_monitoring_enabled: boolean;
}

const SETTINGS = `query E2eUploadSettings($surface: UploadSurface!) {
  uploadSettings(surface: $surface) { surface max_image_mb max_video_mb ai_image_monitoring_enabled }
}`;

const UPDATE = `mutation E2eUpdateUploadSettings($surface: UploadSurface!, $input: UpdateUploadSettingInput!) {
  updateUploadSettings(surface: $surface, input: $input) { surface }
}`;

const SURFACES = [
  { path: '/upload-settings/portals', surface: 'PORTALS', moved: '/settings/portals' },
  { path: '/upload-settings/mobile', surface: 'MOBILE', moved: '/settings/mobile' },
  { path: '/upload-settings/mweb', surface: 'MWEB', moved: '/settings/mweb' },
] as const;

const stored = (surface: string) =>
  cy.gql<{ uploadSettings: SurfaceSettings }>(SETTINGS, { surface }).its('uploadSettings');

describe('Admin · Upload Settings moved to the Uploads console (City Admin, run account)', () => {
  let seat: AdminSeat;

  before(() => {
    cityAdminSeat().then((s) => {
      seat = s;
    });
  });

  beforeEach(() => {
    if (seat) signInAdmin(seat.account);
  });

  after(() => {
    releaseAdminRoles(seat?.account);
  });

  it('UPL-01 each old address shows the moved card linking to the same page in the Uploads console', () => {
    for (const { path, moved } of SURFACES) {
      cy.visitPortal('admin', path);
      cy.byTestId('upload-settings-moved').should('be.visible');
      cy.byTestId('upload-settings-moved-open')
        .should('have.attr', 'href')
        .and('satisfy', (href: string) => href.endsWith(moved));
      cy.byTestId('upload-settings-moved-open').should('have.attr', 'target', '_blank');
    }
  });

  it('UPL-02 a City Admin still reads every surface’s stored sizes', () => {
    for (const { surface } of SURFACES) {
      stored(surface).then((s: SurfaceSettings) => {
        expect(s.surface).to.equal(surface);
        expect(s.max_image_mb, 'image cap').to.be.greaterThan(0);
        expect(s.max_video_mb, 'video cap').to.be.greaterThan(0);
      });
    }
  });

  it('UPL-03 a City Admin’s write is refused by the server, and the stored values stay', () => {
    stored('MWEB').then((before: SurfaceSettings) => {
      adminRaw(UPDATE, {
        surface: 'MWEB',
        input: { max_image_mb: before.max_image_mb, max_video_mb: before.max_video_mb },
      }).then((body) => expectError(body, ACCESS_DENIED));
      stored('MWEB').should('deep.eq', before);
    });
  });

  it('UPL-04 the AI monitoring switch cannot be flipped by a City Admin', () => {
    stored('PORTALS').then((before: SurfaceSettings) => {
      adminRaw(UPDATE, {
        surface: 'PORTALS',
        input: { ai_image_monitoring_enabled: before.ai_image_monitoring_enabled },
      }).then((body) => expectError(body, ACCESS_DENIED));
      stored('PORTALS').its('ai_image_monitoring_enabled').should('eq', before.ai_image_monitoring_enabled);
    });
  });
});
