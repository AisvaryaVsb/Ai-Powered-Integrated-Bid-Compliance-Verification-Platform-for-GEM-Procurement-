import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { Layout } from './components/Layout';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { DashboardPage } from './pages/DashboardPage';
import { TendersPage } from './pages/TendersPage';
import { TenderDetailsPage } from './pages/TenderDetailsPage';
import { VendorsPage } from './pages/VendorsPage';
import { VendorProfilePage } from './pages/VendorProfilePage';
import { BidsModulePage } from './pages/BidsModulePage';
import { AIVerificationPage } from './pages/AIVerificationPage';
import { TechnicalEvaluationPage } from './pages/TechnicalEvaluationPage';
import { FinancialEvaluationPage } from './pages/FinancialEvaluationPage';
import { CompliancePage } from './pages/CompliancePage';
import { RiskAnalysisPage } from './pages/RiskAnalysisPage';
import { BidComparisonPage } from './pages/BidComparisonPage';
import { ReportsPage } from './pages/ReportsPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { AdminModulePage } from './pages/AdminModulePage';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F6F5]">
        <div className="w-10 h-10 rounded-full border-4 border-[#202124] border-t-transparent animate-spin" />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return <Layout>{children}</Layout>;
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />

              {/* 1. Dashboard */}
              <Route path="/" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />

              {/* 2. Tender Management */}
              <Route path="/tenders" element={<ProtectedRoute><TendersPage /></ProtectedRoute>} />
              <Route path="/tenders/:id" element={<ProtectedRoute><TenderDetailsPage /></ProtectedRoute>} />

              {/* 3. Bid Document Management */}
              <Route path="/bids" element={<ProtectedRoute><BidsModulePage /></ProtectedRoute>} />
              <Route path="/bids/submit" element={<ProtectedRoute><BidsModulePage defaultTab="submit" /></ProtectedRoute>} />
              <Route path="/documents/upload" element={<ProtectedRoute><BidsModulePage defaultTab="vault" /></ProtectedRoute>} />

              {/* 4. AI Compliance Verification */}
              <Route path="/ai-verification" element={<ProtectedRoute><AIVerificationPage /></ProtectedRoute>} />
              <Route path="/compliance" element={<ProtectedRoute><CompliancePage /></ProtectedRoute>} />
              <Route path="/risk-analysis" element={<ProtectedRoute><RiskAnalysisPage /></ProtectedRoute>} />

              {/* 5. Technical Evaluation */}
              <Route path="/technical-evaluation" element={<ProtectedRoute><TechnicalEvaluationPage /></ProtectedRoute>} />

              {/* 6. Financial Evaluation */}
              <Route path="/financial-evaluation" element={<ProtectedRoute><FinancialEvaluationPage /></ProtectedRoute>} />
              <Route path="/bid-comparison" element={<ProtectedRoute><BidComparisonPage /></ProtectedRoute>} />

              {/* 7. Vendor Management */}
              <Route path="/vendors" element={<ProtectedRoute><VendorsPage /></ProtectedRoute>} />
              <Route path="/vendors/:id" element={<ProtectedRoute><VendorProfilePage /></ProtectedRoute>} />

              {/* 8. Compliance Reports */}
              <Route path="/reports" element={<ProtectedRoute><ReportsPage /></ProtectedRoute>} />

              {/* 9. Notifications */}
              <Route path="/notifications" element={<ProtectedRoute><NotificationsPage /></ProtectedRoute>} />

              {/* 10. Settings (includes Admin Users & Audit Trail tabs) */}
              <Route path="/settings" element={<ProtectedRoute><AdminModulePage defaultTab="settings" /></ProtectedRoute>} />
              <Route path="/admin" element={<ProtectedRoute><AdminModulePage /></ProtectedRoute>} />
              <Route path="/users" element={<ProtectedRoute><AdminModulePage defaultTab="users" /></ProtectedRoute>} />
              <Route path="/audit-logs" element={<ProtectedRoute><AdminModulePage defaultTab="audit" /></ProtectedRoute>} />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
