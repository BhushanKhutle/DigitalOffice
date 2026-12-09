import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from './components/AppLayout';
import { PublicLayout } from './components/PublicLayout';
import { RequireAuth } from './components/RequireAuth';
import { Spinner } from './components/ui';
import { AuthProvider } from './lib/auth';
import { BusinessProvider } from './lib/business';
import Home from './pages/Home';
import Login from './pages/Login';
import Pricing from './pages/Pricing';

// Editors are large; load them only when opened.
const SheetEditor = lazy(() => import('./editors/sheet/SheetEditor'));
const WriterEditor = lazy(() => import('./editors/writer/WriterEditor'));
const PdfTools = lazy(() => import('./editors/pdf/PdfTools'));

const Dashboard = lazy(() => import('./pages/app/Dashboard'));
const BusinessProfile = lazy(() => import('./pages/app/BusinessProfile'));
const Customers = lazy(() => import('./pages/app/Customers'));
const Products = lazy(() => import('./pages/app/Products'));
const Invoices = lazy(() => import('./pages/app/Invoices'));
const InvoiceForm = lazy(() => import('./pages/app/InvoiceForm'));
const InvoiceView = lazy(() => import('./pages/app/InvoiceView'));
const Finance = lazy(() => import('./pages/app/Finance'));
const Subscription = lazy(() => import('./pages/app/Subscription'));

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Suspense fallback={<Spinner />}>
          <Routes>
            <Route element={<PublicLayout />}>
              <Route path="/" element={<Home />} />
              <Route path="/pricing" element={<Pricing />} />
              <Route path="/login" element={<Login />} />
            </Route>

            {/* Local-first editors: no registration required */}
            <Route path="/sheet" element={<SheetEditor />} />
            <Route path="/writer" element={<WriterEditor />} />
            <Route path="/pdf" element={<PdfTools />} />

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
              <Route path="products" element={<Products />} />
              <Route path="invoices" element={<Invoices />} />
              <Route path="invoices/new" element={<InvoiceForm />} />
              <Route path="invoices/:id" element={<InvoiceView />} />
              <Route path="finance" element={<Finance />} />
              <Route path="subscription" element={<Subscription />} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </AuthProvider>
    </BrowserRouter>
  );
}
