import { useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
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
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showLoginModal, setShowLoginModal] = useState(false);

  return (
    <div className="bizpoa-layout">
      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onOpenLogin={() => setShowLoginModal(true)}
      />

      <div className="bizpoa-main-wrap">
        <Topbar
          onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
          showLoginModal={showLoginModal}
          setShowLoginModal={setShowLoginModal}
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
