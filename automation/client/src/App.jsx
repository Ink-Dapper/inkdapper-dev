import React, { useEffect, useState } from 'react';
import { Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { session } from './api';
import { AppStateProvider } from './state';
import Layout from './components/Layout';
import Login from './pages/Login';
import Sso from './pages/Sso';
import Dashboard from './pages/Dashboard';
import Automations from './pages/Automations';
import AutomationDetail from './pages/AutomationDetail';
import Campaigns from './pages/Campaigns';
import CampaignEditor from './pages/CampaignEditor';
import InstagramPage from './pages/Instagram';
import Leads from './pages/Leads';
import CodChecks from './pages/CodChecks';
import AiStudio from './pages/AiStudio';
import ActivityLog from './pages/ActivityLog';
import Integrations from './pages/Integrations';
import Inbox from './pages/Inbox';
import Trends from './pages/Trends';

const Protected = ({ children }) => (session.get() ? children : <Navigate to="/login" replace />);

export default function App() {
  const navigate = useNavigate();
  const [, force] = useState(0);

  useEffect(() => {
    const onLogout = () => {
      force((n) => n + 1);
      navigate('/login', { replace: true });
    };
    window.addEventListener('autopilot:logout', onLogout);
    return () => window.removeEventListener('autopilot:logout', onLogout);
  }, [navigate]);

  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/sso" element={<Sso />} />
      <Route
        element={
          <Protected>
            <AppStateProvider>
              <Layout />
            </AppStateProvider>
          </Protected>
        }
      >
        <Route index element={<Dashboard />} />
        <Route path="automations" element={<Automations />} />
        <Route path="automations/:key" element={<AutomationDetail />} />
        <Route path="campaigns" element={<Campaigns />} />
        <Route path="campaigns/:id" element={<CampaignEditor />} />
        <Route path="instagram" element={<InstagramPage />} />
        <Route path="inbox" element={<Inbox />} />
        <Route path="trends" element={<Trends />} />
        <Route path="leads" element={<Leads />} />
        <Route path="cod" element={<CodChecks />} />
        <Route path="ai" element={<AiStudio />} />
        <Route path="activity" element={<ActivityLog />} />
        <Route path="integrations" element={<Integrations />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
