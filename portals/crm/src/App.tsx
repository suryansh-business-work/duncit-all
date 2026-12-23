import { Navigate, Route, Routes } from 'react-router';
import { createAuthed, ProfilePage } from '@duncit/shell';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/dashboard';
import VenueLeadsPage from './pages/venue-leads/VenueLeadsPage';
import VenueLeadEditorPage from './pages/venue-leads/VenueLeadEditorPage';
import VenueLeadDetailPage from './pages/venue-leads/VenueLeadDetailPage';
import HostLeadsPage from './pages/host-leads/HostLeadsPage';
import EcommLeadsPage from './pages/ecomm-leads/EcommLeadsPage';
import EcommLeadEditorPage from './pages/ecomm-leads/EcommLeadEditorPage';
import EcommLeadDetailPage from './pages/ecomm-leads/EcommLeadDetailPage';
import ProspectLeadsPage from './pages/prospect-leads/ProspectLeadsPage';
import ProspectLeadEditorPage from './pages/prospect-leads/ProspectLeadEditorPage';
import ProspectLeadDetailPage from './pages/prospect-leads/ProspectLeadDetailPage';
import HostLeadEditorPage from './pages/host-leads/HostLeadEditorPage';
import HostLeadDetailPage from './pages/host-leads/HostLeadDetailPage';
import ManageDynamicFieldsPage from './pages/ManageDynamicFieldsPage';
import LeadQualitySettingsPage from './pages/lead-quality-settings';
import LeadResearchPage from './pages/lead-research';
import LeadQualityAnalyticsPage from './pages/lead-quality-analytics';
import LeadsFunnelPage from './pages/leads-funnel';
import LeadsDashboardPage from './pages/leads-dashboard';
import LeadStagesSettingsPage from './pages/lead-stages-settings';
import CallPromptsPage from './pages/call-prompts';
import CallWorkflowsPage from './pages/call-workflows';
import CallWorkflowBuilderPage from './pages/call-workflows/builder';
import EmailTemplatesPage from './pages/email-templates';
import EmailTemplateEditorPage from './pages/email-templates/EditorPage';
import EmailTemplateSettingsPage from './pages/email-templates/settings';
import RemindersPage from './pages/reminders';
import ServicesOfferedPage from './pages/data/services-offered';
import UserLeadsPage from './pages/user-leads/UserLeadsPage';
import UserLeadDetailPage from './pages/user-leads/UserLeadDetailPage';
import WaBroadcastDetailPage from './pages/user-leads/broadcasts/BroadcastDetailPage';
import WhatsAppLeadGeneratorPage from './pages/tools/whatsapp/WhatsAppLeadGeneratorPage';
import WhatsAppGroupsPage from './pages/tools/whatsapp/WhatsAppGroupsPage';
import EmailVerifierPage from './pages/tools/email-verifier';
import MoveLeadsPage from './pages/tools/move-leads';
import PublicSurveyPage from './pages/public-survey';
import AmenitiesPage from './pages/data/venues/AmenitiesPage';
import EventSuitabilityPage from './pages/data/venues/EventSuitabilityPage';
import DownloadAppPage from './pages/download-app';
import CrmAppSettingsPage from './pages/download-app/settings';
import { NotetakerConsole, NotetakerMeetingPage } from '@duncit/notetaker';
import AppShell from './components/AppShell';
import { ExtractionProvider, ExtractionWidget } from './pages/tools/whatsapp/extraction';
import { EmailStatusProvider } from './components/email-status';
import { CallSessionProvider } from './components/call-window';
import { getToken } from './lib/session';

const authed = createAuthed({
  getToken,
  wrap: (el) => <AppShell>{el}</AppShell>,
});

export default function App() {
  return (
    <EmailStatusProvider>
    <CallSessionProvider>
    <ExtractionProvider>
      <Routes>
        <Route path="/profile" element={authed(<ProfilePage />)} />
        <Route path="/login" element={<LoginPage />} />
      {/* Public, no-login survey fill page reached via a generated share link. */}
      <Route path="/s/:token" element={<PublicSurveyPage />} />
      <Route path="/" element={authed(<DashboardPage />)} />
      <Route path="/venue-leads" element={authed(<VenueLeadsPage />)} />
      <Route path="/venue-leads/services" element={<Navigate to="/data/services-offered" replace />} />
      <Route path="/venue-leads/new" element={authed(<VenueLeadEditorPage />)} />
      <Route path="/venue-leads/:id/view" element={authed(<VenueLeadDetailPage />)} />
      <Route path="/venue-leads/:id" element={authed(<VenueLeadEditorPage />)} />
      <Route path="/host-leads" element={authed(<HostLeadsPage />)} />
      <Route path="/host-leads/services" element={<Navigate to="/data/services-offered" replace />} />
      <Route path="/host-leads/new" element={authed(<HostLeadEditorPage />)} />
      <Route path="/host-leads/:id/view" element={authed(<HostLeadDetailPage />)} />
      <Route path="/host-leads/:id" element={authed(<HostLeadEditorPage />)} />
      <Route path="/ecomm-leads" element={authed(<EcommLeadsPage />)} />
      <Route path="/ecomm-leads/services" element={<Navigate to="/data/services-offered" replace />} />
      <Route path="/ecomm-leads/new" element={authed(<EcommLeadEditorPage />)} />
      <Route path="/ecomm-leads/:id/view" element={authed(<EcommLeadDetailPage />)} />
      <Route path="/ecomm-leads/:id" element={authed(<EcommLeadEditorPage />)} />
      <Route path="/creator-leads" element={authed(<ProspectLeadsPage entity="CREATOR_LEAD" />)} />
      <Route path="/creator-leads/new" element={authed(<ProspectLeadEditorPage entity="CREATOR_LEAD" />)} />
      <Route path="/creator-leads/:id/view" element={authed(<ProspectLeadDetailPage entity="CREATOR_LEAD" />)} />
      <Route path="/creator-leads/:id" element={authed(<ProspectLeadEditorPage entity="CREATOR_LEAD" />)} />
      <Route path="/community-leads" element={authed(<ProspectLeadsPage entity="COMMUNITY_LEAD" />)} />
      <Route path="/community-leads/new" element={authed(<ProspectLeadEditorPage entity="COMMUNITY_LEAD" />)} />
      <Route path="/community-leads/:id/view" element={authed(<ProspectLeadDetailPage entity="COMMUNITY_LEAD" />)} />
      <Route path="/community-leads/:id" element={authed(<ProspectLeadEditorPage entity="COMMUNITY_LEAD" />)} />
      <Route path="/user-leads" element={authed(<UserLeadsPage />)} />
      <Route path="/user-leads/broadcasts/:id" element={authed(<WaBroadcastDetailPage />)} />
      <Route path="/user-leads/:id" element={authed(<UserLeadDetailPage />)} />
      <Route path="/tools/whatsapp" element={authed(<WhatsAppLeadGeneratorPage />)} />
      <Route path="/tools/whatsapp-groups" element={authed(<WhatsAppGroupsPage />)} />
      <Route path="/tools/email-verifier" element={authed(<EmailVerifierPage />)} />
      <Route path="/tools/move-leads" element={authed(<MoveLeadsPage />)} />
      <Route path="/call-prompts" element={authed(<CallPromptsPage />)} />
      <Route path="/call-workflows" element={authed(<CallWorkflowsPage />)} />
      <Route path="/call-workflows/new" element={authed(<CallWorkflowBuilderPage />)} />
      <Route path="/call-workflows/:id" element={authed(<CallWorkflowBuilderPage />)} />
      <Route path="/email-templates" element={authed(<EmailTemplatesPage />)} />
      <Route path="/email-templates/settings" element={authed(<EmailTemplateSettingsPage />)} />
      <Route path="/email-templates/:id" element={authed(<EmailTemplateEditorPage />)} />
      <Route path="/reminders" element={authed(<RemindersPage />)} />
      <Route path="/notetaker" element={authed(<NotetakerConsole source="CRM" />)} />
      <Route path="/notetaker/:id" element={authed(<NotetakerMeetingPage />)} />
      <Route path="/data/services-offered" element={authed(<ServicesOfferedPage />)} />
      <Route path="/data/venues/amenities" element={authed(<AmenitiesPage />)} />
      <Route path="/data/venues/event-suitability" element={authed(<EventSuitabilityPage />)} />
      <Route path="/settings/dynamic-fields" element={authed(<ManageDynamicFieldsPage />)} />
      <Route path="/settings/lead-quality" element={authed(<LeadQualitySettingsPage />)} />
      <Route path="/settings/lead-stages" element={authed(<LeadStagesSettingsPage />)} />
      <Route path="/leads-dashboard" element={authed(<LeadsDashboardPage />)} />
      <Route path="/leads-funnel" element={authed(<LeadsFunnelPage />)} />
      <Route path="/lead-research" element={authed(<LeadResearchPage />)} />
      <Route path="/lead-quality/analytics" element={authed(<LeadQualityAnalyticsPage />)} />
      <Route path="/download-app" element={authed(<DownloadAppPage />)} />
      <Route path="/download-app/settings" element={authed(<CrmAppSettingsPage />)} />
      <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <ExtractionWidget />
    </ExtractionProvider>
    </CallSessionProvider>
    </EmailStatusProvider>
  );
}
