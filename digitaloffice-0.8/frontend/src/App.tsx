import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from './components/AppLayout';
import { DialogsProvider } from './components/Dialog';
import { ToastProvider } from './components/Toast';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PublicLayout } from './components/PublicLayout';
import { RequireAuth } from './components/RequireAuth';
import { Spinner } from './components/ui';
import { AuthProvider, useAuth } from './lib/auth';
import { BusinessProvider } from './lib/business';
import Home from './pages/Home';
import Login from './pages/Login';
import Pricing from './pages/Pricing';
import Register from './pages/Register';
import { ForgotPassword, ResetPassword, VerifyEmail } from './pages/AuthPages';

// Editors are large; load them only when opened.
const SheetEditor = lazy(() => import('./editors/sheet/SheetEditor'));
const WriterEditor = lazy(() => import('./editors/writer/WriterEditor'));
const PdfTools = lazy(() => import('./editors/pdf/PdfTools'));

const Dashboard = lazy(() => import('./pages/app/Dashboard'));
const BusinessProfile = lazy(() => import('./pages/app/BusinessProfile'));
const Customers = lazy(() => import('./pages/app/Customers'));
const CustomerLedger = lazy(() => import('./pages/app/CustomerLedger'));
const Products = lazy(() => import('./pages/app/Products'));
const Invoices = lazy(() => import('./pages/app/Invoices'));
const InvoiceForm = lazy(() => import('./pages/app/InvoiceForm'));
const InvoiceView = lazy(() => import('./pages/app/InvoiceView'));
const Finance = lazy(() => import('./pages/app/Finance'));
const Subscription = lazy(() => import('./pages/app/Subscription'));
const Quotations = lazy(() => import('./pages/app/Quotations'));
const QuotationForm = lazy(() => import('./pages/app/QuotationForm'));
const QuotationView = lazy(() => import('./pages/app/QuotationView'));
const Suppliers = lazy(() => import('./pages/app/Suppliers'));
const Purchases = lazy(() => import('./pages/app/Purchases'));
const PurchaseForm = lazy(() => import('./pages/app/PurchaseForm'));
const PurchaseView = lazy(() => import('./pages/app/PurchaseView'));
const Employees = lazy(() => import('./pages/app/Employees'));
const Attendance = lazy(() => import('./pages/app/Attendance'));
const Salary = lazy(() => import('./pages/app/Salary'));
const Reports = lazy(() => import('./pages/app/Reports'));
const AuditLogs = lazy(() => import('./pages/app/AuditLogs'));
const Team = lazy(() => import('./pages/app/Team'));
const Account = lazy(() => import('./pages/app/Account'));
const MyFiles = lazy(() => import('./pages/MyFiles'));
const Reminders = lazy(() => import('./pages/app/Reminders'));
const POS = lazy(() => import('./pages/app/POS'));
const PosAdmin = lazy(() => import('./pages/app/PosAdmin'));
const PosReports = lazy(() => import('./pages/app/PosReports'));

/** Signed-in users see My Files inside the workspace layout; guests get the standalone page. */
function FilesRoute() {
  const { user, loading } = useAuth();
  if (loading) return <Spinner />;
  if (user) return <Navigate to="/app/files" replace />;
  return <ErrorBoundary><MyFiles /></ErrorBoundary>;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
        <DialogsProvider>
        <Suspense fallback={<Spinner />}>
          <Routes>
            <Route element={<PublicLayout />}>
              <Route path="/" element={<Home />} />
              <Route path="/pricing" element={<Pricing />} />
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route path="/verify-email" element={<VerifyEmail />} />
              <Route path="/forgot-password" element={<ForgotPassword />} />
              <Route path="/reset-password" element={<ResetPassword />} />
            </Route>

            {/* Local-first editors: no registration required */}
            <Route path="/sheet" element={<ErrorBoundary><SheetEditor /></ErrorBoundary>} />
            <Route path="/writer" element={<ErrorBoundary><WriterEditor /></ErrorBoundary>} />
            <Route path="/pdf" element={<ErrorBoundary><PdfTools /></ErrorBoundary>} />
            {/* My Files outside the workspace: works without sign-in (browser files only) */}
            <Route path="/files" element={<FilesRoute />} />

            <Route
              path="/app"
              element={
                <RequireAuth>
                  <BusinessProvider>
                    <AppLayout />
                  </BusinessProvider>
                </RequireAuth>
              }
            >
              <Route index element={<Dashboard />} />
              <Route path="business" element={<BusinessProfile />} />
              <Route path="customers" element={<Customers />} />
              <Route path="customers/:id/ledger" element={<CustomerLedger />} />
              <Route path="products" element={<Products />} />
              <Route path="pos" element={<POS />} />
              <Route path="pos-admin" element={<PosAdmin />} />
              <Route path="pos-reports" element={<PosReports />} />
              <Route path="invoices" element={<Invoices />} />
              <Route path="invoices/new" element={<InvoiceForm />} />
              <Route path="invoices/:id" element={<InvoiceView />} />
              <Route path="finance" element={<Finance />} />
              <Route path="subscription" element={<Subscription />} />
              <Route path="quotations" element={<Quotations />} />
              <Route path="quotations/new" element={<QuotationForm />} />
              <Route path="quotations/:id" element={<QuotationView />} />
              <Route path="quotations/:id/edit" element={<QuotationForm />} />
              <Route path="suppliers" element={<Suppliers />} />
              <Route path="purchases" element={<Purchases />} />
              <Route path="purchases/new" element={<PurchaseForm />} />
              <Route path="purchases/:id" element={<PurchaseView />} />
              <Route path="employees" element={<Employees />} />
              <Route path="attendance" element={<Attendance />} />
              <Route path="salary" element={<Salary />} />
              <Route path="reports" element={<Reports />} />
              <Route path="audit-logs" element={<AuditLogs />} />
              <Route path="team" element={<Team />} />
              <Route path="account" element={<Account />} />
              <Route path="files" element={<MyFiles />} />
              <Route path="reminders" element={<Reminders />} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
        </DialogsProvider>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
