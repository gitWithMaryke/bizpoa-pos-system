import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../services/api';
import { usePos } from '../context/PosContext';
import { SalesOverviewChart } from '../components/DashboardCharts';
import ProductFormModal from '../components/ProductFormModal';

function DashboardPage() {
  const navigate = useNavigate();
  const { formatMoney, user, shopVersion, refreshStats } = usePos();
  const [summary, setSummary] = useState(null);
  const [periodDays, setPeriodDays] = useState('7');
  const [loading, setLoading] = useState(true);
  const [showAddProduct, setShowAddProduct] = useState(false);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get(`dashboard/summary/?days=${periodDays}`);
      setSummary(res.data);
    } catch (err) {
      console.error('Failed to load dashboard:', err);
    } finally {
      setLoading(false);
    }
  }, [periodDays]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard, shopVersion]);

  if (loading && !summary) {
    return (
      <div className="p-5 text-center text-muted">
        <div className="spinner-border spinner-border-sm me-2 text-primary" />
        Loading BizPoa POS dashboard...
      </div>
    );
  }

  const data = summary || {
    revenue_today: 0,
    revenue_change_pct: 0,
    total_products: 0,
    total_customers: 0,
    outstanding_loans: 0,
    sales_performance: [],
    last_week_performance: [],
    period_sales: 0,
    low_stock_count: 0,
  };

  const displayName = user?.username || 'Shopkeeper';
  const shownSales = periodDays === '1' ? data.revenue_today : data.period_sales ?? data.revenue_today;

  return (
    <div className="d-flex flex-column gap-4">
      {/* Header Row */}
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
        <div>
          <h3 className="fw-bold mb-0" style={{ color: '#0F172A', letterSpacing: '-0.02em' }}>
            Dashboard
          </h3>
          <small className="text-muted">Welcome back, {displayName}!</small>
        </div>

        <div className="d-flex align-items-center gap-2">
          <div className="input-group input-group-sm" style={{ width: 'auto' }}>
            <span className="input-group-text bg-white border-end-0 text-muted">
              <i className="bi bi-calendar3" />
            </span>
            <select
              className="form-select form-select-sm border-start-0 fw-semibold"
              value={periodDays}
              onChange={(e) => setPeriodDays(e.target.value)}
            >
              <option value="1">Today</option>
              <option value="7">Last 7 Days</option>
              <option value="30">Last 30 Days</option>
            </select>
          </div>
        </div>
      </div>

      {/* 4 KPI Cards matching screenshot */}
      <div className="row g-3">
        <div className="col-sm-6 col-xl-3">
          <div className="bizpoa-card p-3 h-100 d-flex align-items-center gap-3">
            <div className="bizpoa-kpi-icon" style={{ backgroundColor: '#DBEAFE', color: '#2563EB' }}>
              <i className="bi bi-cart-check-fill" />
            </div>
            <div className="min-width-0">
              <div className="text-muted small fw-medium">Total Sales</div>
              <div className="fs-4 fw-bold mono-num text-dark">{formatMoney(shownSales)}</div>
              <div className="small fw-semibold" style={{ color: '#16A34A', fontSize: '0.76rem' }}>
                <i className="bi bi-arrow-up-short" />
                {data.revenue_change_pct >= 0 ? `+${data.revenue_change_pct}%` : `${data.revenue_change_pct}%`}
              </div>
            </div>
          </div>
        </div>

        <div className="col-sm-6 col-xl-3">
          <div className="bizpoa-card p-3 h-100 d-flex align-items-center gap-3">
            <div className="bizpoa-kpi-icon" style={{ backgroundColor: '#DCFCE7', color: '#16A34A' }}>
              <i className="bi bi-bag-check-fill" />
            </div>
            <div className="min-width-0">
              <div className="text-muted small fw-medium">Total Products</div>
              <div className="fs-4 fw-bold mono-num text-dark">{data.total_products ?? 0}</div>
              <div className="small fw-semibold" style={{ color: data.low_stock_count > 0 ? '#D97706' : '#16A34A', fontSize: '0.76rem' }}>
                {data.low_stock_count > 0 ? `${data.low_stock_count} low stock` : 'Stock healthy'}
              </div>
            </div>
          </div>
        </div>

        <div className="col-sm-6 col-xl-3">
          <div className="bizpoa-card p-3 h-100 d-flex align-items-center gap-3">
            <div className="bizpoa-kpi-icon" style={{ backgroundColor: '#EDE9FE', color: '#7C3AED' }}>
              <i className="bi bi-people-fill" />
            </div>
            <div className="min-width-0">
              <div className="text-muted small fw-medium">Customers</div>
              <div className="fs-4 fw-bold mono-num text-dark">{data.total_customers ?? 0}</div>
              <div className="small fw-semibold" style={{ color: '#16A34A', fontSize: '0.76rem' }}>
                Registered profiles
              </div>
            </div>
          </div>
        </div>

        <div className="col-sm-6 col-xl-3">
          <div className="bizpoa-card p-3 h-100 d-flex align-items-center gap-3">
            <div className="bizpoa-kpi-icon" style={{ backgroundColor: '#FFEDD5', color: '#EA580C' }}>
              <i className="bi bi-cash-stack" />
            </div>
            <div className="min-width-0">
              <div className="text-muted small fw-medium">Outstanding Loans</div>
              <div className="fs-4 fw-bold mono-num text-dark">{formatMoney(data.outstanding_loans)}</div>
              <Link to="/loans" className="small fw-semibold text-decoration-none" style={{ color: '#EA580C', fontSize: '0.76rem' }}>
                Track repayments →
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Sales Overview + Quick Actions */}
      <div className="row g-3">
        <div className="col-lg-8">
          <div className="bizpoa-card p-4 h-100">
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
              <h5 className="fw-bold mb-0" style={{ color: '#0F172A' }}>
                Sales Overview
              </h5>
              <div className="d-flex align-items-center gap-3 small">
                <span className="d-inline-flex align-items-center gap-1 fw-medium text-dark">
                  <span className="rounded-circle d-inline-block" style={{ width: 9, height: 9, backgroundColor: '#0D9488' }} />
                  This Week
                </span>
                <span className="d-inline-flex align-items-center gap-1 fw-medium text-muted">
                  <span className="rounded-circle d-inline-block" style={{ width: 9, height: 9, backgroundColor: '#94A3B8' }} />
                  Last Week
                </span>
              </div>
            </div>
            <SalesOverviewChart data={data.sales_performance} lastWeek={data.last_week_performance} />
          </div>
        </div>

        <div className="col-lg-4">
          <div className="bizpoa-card p-4 h-100 d-flex flex-column">
            <h5 className="fw-bold mb-3" style={{ color: '#0F172A' }}>
              Quick Actions
            </h5>
            <div className="d-flex flex-column gap-2.5 flex-grow-1 justify-content-center">
              <button
                type="button"
                className="btn btn-qa-teal py-2.5 px-3 rounded-3 fw-semibold d-flex align-items-center gap-2 text-start shadow-sm"
                onClick={() => navigate('/sales')}
              >
                <i className="bi bi-cart-plus-fill fs-5" />
                <span>New Sale</span>
              </button>

              <button
                type="button"
                className="btn btn-qa-blue py-2.5 px-3 rounded-3 fw-semibold d-flex align-items-center gap-2 text-start shadow-sm"
                onClick={() => setShowAddProduct(true)}
              >
                <i className="bi bi-box-seam-fill fs-5" />
                <span>Add Product</span>
              </button>

              <button
                type="button"
                className="btn btn-qa-purple py-2.5 px-3 rounded-3 fw-semibold d-flex align-items-center gap-2 text-start shadow-sm"
                onClick={() => navigate('/customers')}
              >
                <i className="bi bi-person-plus-fill fs-5" />
                <span>Add Customer</span>
              </button>

              <button
                type="button"
                className="btn btn-qa-orange py-2.5 px-3 rounded-3 fw-semibold d-flex align-items-center gap-2 text-start shadow-sm"
                onClick={() => navigate('/loans')}
              >
                <i className="bi bi-cash-coin fs-5" />
                <span>Record Loan</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <ProductFormModal
        isOpen={showAddProduct}
        onClose={() => setShowAddProduct(false)}
        onSaved={() => {
          loadDashboard();
          refreshStats();
        }}
      />
    </div>
  );
}

export default DashboardPage;
