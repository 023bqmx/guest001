import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import './styles.css';
import { SessionProvider } from './session.jsx';
import { ToastProvider } from './components/ui.jsx';
import { SupportFab } from './components/Support.jsx';
import { UserLayout } from './components/UserLayout.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { RequestAccountPage } from './pages/RequestAccountPage.jsx';
import { ChangePinPage } from './pages/ChangePinPage.jsx';
import { DashboardPage } from './pages/DashboardPage.jsx';
import { DepositPage } from './pages/DepositPage.jsx';
import { TransferPage } from './pages/TransferPage.jsx';
import { HistoryPage } from './pages/HistoryPage.jsx';
import { AdminProvider } from './admin/AdminContext.jsx';
import { AdminLayout } from './admin/AdminLayout.jsx';
import { OverviewPage } from './admin/OverviewPage.jsx';
import { AccountsPage } from './admin/AccountsPage.jsx';
import { AccountDetailPage } from './admin/AccountDetailPage.jsx';
import { CreateAccountPage } from './admin/CreateAccountPage.jsx';
import { TransactionsPage } from './admin/TransactionsPage.jsx';
import { RequestsPage } from './admin/RequestsPage.jsx';
import { AuditPage } from './admin/AuditPage.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <ToastProvider>
        <Routes>
          <Route path="/admin" element={<AdminProvider><AdminLayout /></AdminProvider>}>
            <Route index element={<OverviewPage />} />
            <Route path="accounts" element={<AccountsPage />} />
            <Route path="accounts/:id" element={<AccountDetailPage />} />
            <Route path="create" element={<CreateAccountPage />} />
            <Route path="transactions" element={<TransactionsPage />} />
            <Route path="requests" element={<RequestsPage />} />
            <Route path="audit" element={<AuditPage />} />
          </Route>
          <Route path="*" element={
            <SessionProvider>
              <Routes>
                <Route path="/login" element={<LoginPage />} />
                <Route path="/request-account" element={<RequestAccountPage />} />
                <Route path="/change-pin" element={<ChangePinPage />} />
                <Route element={<UserLayout />}>
                  <Route index element={<DashboardPage />} />
                  <Route path="deposit" element={<DepositPage />} />
                  <Route path="transfer" element={<TransferPage />} />
                  <Route path="history" element={<HistoryPage />} />
                </Route>
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </SessionProvider>
          } />
        </Routes>
        <SupportFab />
      </ToastProvider>
    </BrowserRouter>
  </StrictMode>,
);
