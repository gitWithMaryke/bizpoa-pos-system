import { useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { usePos } from './context/PosContext';
import LoginScreen from './components/LoginScreen';
import Sidebar from './components/Sidebar';
import Topbar from './components/Topbar';
import DashboardPage from './pages/DashboardPage';
import SalesPage from './pages/SalesPage';
import StockPage from './pages/StockPage';
import CustomersPage from './pages/CustomersPage';
import LoansPage from './pages/LoansPage';
import RepaymentsPage from './pages/RepaymentsPage';
import ReportsPage from './pages/ReportsPage';
import SettingsPage from './pages/SettingsPage';
import SuppliersPage from './pages/SuppliersPage';
import ReceivingPage from './pages/ReceivingPage';

function App() {
  const { user, authChecked } = usePos();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  if (!authChecked) {
    return (
      <div className="min-vh-100 d-flex align-items-center justify-content-center" style={{ backgroundColor: '#F1F5F9' }}>
        <div className="text-center text-muted">
          <div className="spinner-border text-primary mb-2" />
          <div className="small fw-semibold">Loading BizPoa POS...</div>
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginScreen />;
  }

  return (
    <div className="bizpoa-layout">
      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <div className="bizpoa-main-wrap">
        <Topbar
          onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
        />

        <main className="bizpoa-content">
          <Routes>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/sales" element={<SalesPage />} />
            <Route path="/shop" element={<Navigate to="/sales" replace />} />
            <Route path="/products" element={<StockPage />} />
            <Route path="/stock" element={<Navigate to="/products" replace />} />
            <Route path="/suppliers" element={<SuppliersPage />} />
            <Route path="/receiving" element={<ReceivingPage />} />
            <Route path="/customers" element={<CustomersPage />} />
            <Route path="/loans" element={<LoansPage />} />
            <Route path="/repayments" element={<RepaymentsPage />} />
            <Route path="/reports" element={<ReportsPage />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}

export default App;
