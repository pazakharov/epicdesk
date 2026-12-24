import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router';
import { AppShell } from './components/AppShell';
import { AuthBootstrap, GuestOnly, RequireAuth } from './components/AuthGate';
import { BacklogPage } from './pages/BacklogPage';
import { ToastProvider } from './lib/toast';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { HelpPage } from './pages/HelpPage';
import { InvitationsPage } from './pages/InvitationsPage';
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage';
import { VerifyEmailPage } from './pages/auth/VerifyEmailPage';
import { AgentsPage } from './pages/AgentsPage';
import { BoardPage } from './pages/BoardPage';
import { BoardsPage } from './pages/BoardsPage';
import { MembersPage } from './pages/MembersPage';
import { ProjectDashboardPage } from './pages/ProjectDashboardPage';
import { ProjectPage } from './pages/ProjectPage';
import { ProjectSettingsPage } from './pages/ProjectSettingsPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { SprintsPage } from './pages/SprintsPage';
import { TaskPage } from './pages/TaskPage';
import { TokenIssuedPage } from './pages/TokenIssuedPage';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export function App() {
  return (
    <AuthBootstrap>
      <ToastProvider>
        <ScrollToTop />
        <Routes>
          <Route
            path="/login"
            element={
              <GuestOnly>
                <LoginPage />
              </GuestOnly>
            }
          />
          <Route
            path="/register"
            element={
              <GuestOnly>
                <RegisterPage />
              </GuestOnly>
            }
          />
          <Route
            path="/forgot-password"
            element={
              <GuestOnly>
                <ForgotPasswordPage />
              </GuestOnly>
            }
          />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />

          <Route
            element={
              <RequireAuth>
                <AppShell />
              </RequireAuth>
            }
          >
            <Route path="/projects" element={<ProjectsPage />} />
            <Route path="/invitations" element={<InvitationsPage />} />
            <Route path="/projects/:projectId" element={<ProjectDashboardPage />} />
            <Route path="/projects/:projectId/epics" element={<ProjectPage />} />
            <Route path="/projects/:projectId/backlog" element={<BacklogPage />} />
            <Route path="/projects/:projectId/boards" element={<BoardsPage />} />
            <Route path="/projects/:projectId/boards/:boardId" element={<BoardPage />} />
            <Route path="/projects/:projectId/tasks/:taskId" element={<TaskPage />} />
            <Route path="/projects/:projectId/sprints" element={<SprintsPage />} />
            <Route path="/projects/:projectId/members" element={<MembersPage />} />
            <Route path="/projects/:projectId/settings" element={<ProjectSettingsPage />} />
            <Route path="/agents" element={<AgentsPage />} />
            <Route path="/help" element={<HelpPage />} />
            <Route path="/agents/tokens/issued" element={<TokenIssuedPage />} />
          </Route>

          <Route path="/" element={<Navigate to="/projects" replace />} />
          <Route path="*" element={<Navigate to="/projects" replace />} />
        </Routes>
      </ToastProvider>
    </AuthBootstrap>
  );
}
