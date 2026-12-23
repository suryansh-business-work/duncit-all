import { Navigate, Route, Routes } from 'react-router';
import { createAuthed, ProfilePage } from '@duncit/shell';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import ExpensesPage, { ExpenseClaimPage } from './pages/expenses';
import MyTargetsPage, { TargetDetailPage } from './pages/targets';
import MyHrRecordPage from './pages/my-record/MyHrRecordPage';
import PayslipsPage, { PayslipDetailPage } from './pages/payslips';
import LeavePage from './pages/leave';
import CalendarPage from './pages/calendar';
import BankAccountPage from './pages/bank-account';
import { NotetakerConsole, NotetakerMeetingPage } from '@duncit/notetaker';
import AppShell from './components/AppShell';
import { getToken } from './lib/session';

const authed = createAuthed({ getToken, wrap: (el) => <AppShell>{el}</AppShell> });

export default function App() {
  return (
    <Routes>
        <Route path="/profile" element={authed(<ProfilePage />)} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/" element={authed(<DashboardPage />)} />
      <Route path="/expenses" element={authed(<ExpensesPage />)} />
      <Route path="/expenses/new" element={authed(<ExpenseClaimPage />)} />
      <Route path="/expenses/:expenseId/edit" element={authed(<ExpenseClaimPage />)} />
      <Route path="/targets" element={authed(<MyTargetsPage />)} />
      <Route path="/targets/:targetId" element={authed(<TargetDetailPage />)} />
      <Route path="/my-record" element={authed(<MyHrRecordPage />)} />
      <Route path="/payslips" element={authed(<PayslipsPage />)} />
      <Route path="/payslips/:payslipId" element={authed(<PayslipDetailPage />)} />
      <Route path="/leave" element={authed(<LeavePage />)} />
      <Route path="/leave/team" element={authed(<LeavePage />)} />
      <Route path="/calendar" element={authed(<CalendarPage />)} />
      <Route path="/notetaker" element={authed(<NotetakerConsole source="EMPLOYEE" />)} />
      <Route path="/notetaker/:id" element={authed(<NotetakerMeetingPage />)} />
      <Route path="/bank-account" element={authed(<BankAccountPage />)} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
