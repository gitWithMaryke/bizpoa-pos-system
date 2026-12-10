import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api';
import { usePos } from '../context/PosContext';
import { PaymentMethodChart, SalesTrendBarChart } from '../components/DashboardCharts';
import { getCategoryHue, getMonogram } from '../utils/productVisuals';

function TopProductAvatar({ product }) {
  const [failed, setFailed] = useState(false);
  const hue = getCategoryHue(product.name);
  if (!product.image || failed) {
    return (
      <div
        className="rounded-3 d-flex align-items-center justify-content-center fw-bold flex-shrink-0"
        style={{ width: 38, height: 38, backgroundColor: `${hue}18`, color: hue, fontSize: '0.78rem' }}
      >
        {getMonogram(product.name)}
      </div>
    );
  }
  return (
    <img
      src={product.image}
      alt={product.name}
      className="rounded-3 border flex-shrink-0"
      style={{ width: 38, height: 38, objectFit: 'cover' }}
      onError={() => setFailed(true)}
    />
  );
}

function ReportsPage() {
  const { formatMoney, shopVersion } = usePos();
  const [days, setDays] = useState('30');
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get(`dashboard/summary/?days=${days}`);
      setSummary(res.data);
    } catch (err) {
      console.error('Failed to load reports:', err);
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    loadReports();
  }, [loadReports, shopVersion]);

  if (loading && !summary) {
    return (
      <div className="p-5 text-center text-muted">
        <div className="spinner-border spinner-border-sm me-2 text-primary" />
        Loading business reports...
      </div>
    );
  }

  const data = summary || {
    period_sales: 0,
    period_profit: 0,
    revenue_change_pct: 0,
    profit_change_pct: 0,
    outstanding_loans: 0,
    total_loans: 0,
    total_customers: 0,
    sales_trend: [],
    popular_products: [],
    payment_method_performance: [],
    finances: {},
  };

  return (
    <div className="d-flex flex-column gap-4">
      {/* Header matching Screenshot 6 */}
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
        <div className="d-flex align-items-center gap-2">
          <Link to="/dashboard" className="btn btn-light border btn-sm rounded-3" title="Back to Dashboard">
            <i className="bi bi-arrow-left" />
          </Link>
          <div>
            <h3 className="fw-bold mb-0" style={{ color: '#0F172A' }}>
              Reports
            </h3>
            <small className="text-muted">View business reports — sales, profits, loans &amp; inventory</small>
          </div>
        </div>

        <div className="input-group input-group-sm" style={{ width: 'auto' }}>
          <span className="input-group-text bg-white border-end-0 text-muted">
            <i className="bi bi-calendar3" />
          </span>
          <select
            className="form-select form-select-sm border-start-0 fw-semibold"
            value={days}
            onChange={(e) => setDays(e.target.value)}
          >
            <option value="7">Last 7 Days</option>
            <option value="30">Last 30 Days</option>
            <option value="90">Last 90 Days</option>
            <option value="0">All Time</option>
          </select>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="row g-3">
        <div className="col-sm-6 col-xl-3">
          <div className="bizpoa-card p-3 h-100 d-flex align-items-center gap-3">
            <div className="bizpoa-kpi-icon" style={{ backgroundColor: '#DBEAFE', color: '#2563EB' }}>
              <i className="bi bi-graph-up-arrow" />
            </div>
            <div>
              <div className="text-muted small fw-medium">Total Sales</div>
              <div className="fs-4 fw-bold mono-num text-dark">{formatMoney(data.period_sales)}</div>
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
              <i className="bi bi-bag-fill" />
            </div>
            <div>
              <div className="text-muted small fw-medium">Total Profit</div>
              <div className="fs-4 fw-bold mono-num text-dark">{formatMoney(data.period_profit)}</div>
              <div className="small fw-semibold" style={{ color: '#16A34A', fontSize: '0.76rem' }}>
                Gross margin
              </div>
            </div>
          </div>
        </div>

        <div className="col-sm-6 col-xl-3">
          <div className="bizpoa-card p-3 h-100 d-flex align-items-center gap-3">
            <div className="bizpoa-kpi-icon" style={{ backgroundColor: '#EDE9FE', color: '#7C3AED' }}>
              <i className="bi bi-wallet2" />
            </div>
            <div>
              <div className="text-muted small fw-medium">Outstanding Loans</div>
              <div className="fs-4 fw-bold mono-num text-dark">{formatMoney(data.outstanding_loans)}</div>
              <div className="small text-muted" style={{ fontSize: '0.74rem' }}>
                Total lent: {formatMoney(data.total_loans)}
              </div>
            </div>
          </div>
        </div>

        <div className="col-sm-6 col-xl-3">
          <div className="bizpoa-card p-3 h-100 d-flex align-items-center gap-3">
            <div className="bizpoa-kpi-icon" style={{ backgroundColor: '#FFEDD5', color: '#EA580C' }}>
              <i className="bi bi-people-fill" />
            </div>
            <div>
              <div className="text-muted small fw-medium">Total Customers</div>
              <div className="fs-4 fw-bold mono-num text-dark">{data.total_customers ?? 0}</div>
              <div className="small text-muted" style={{ fontSize: '0.74rem' }}>
                Active profiles
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Sales Trend Bar Chart + Top Products */}
      <div className="row g-3">
        <div className="col-lg-7">
          <div className="bizpoa-card p-4 h-100">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h5 className="fw-bold mb-0">Sales Trend</h5>
              <span className="d-inline-flex align-items-center gap-1 small fw-medium">
                <span className="rounded-circle d-inline-block" style={{ width: 9, height: 9, backgroundColor: '#0D9488' }} />
                Sales
              </span>
            </div>
            <SalesTrendBarChart data={data.sales_trend} />
          </div>
        </div>

        <div className="col-lg-5">
          <div className="bizpoa-card p-4 h-100">
            <h5 className="fw-bold mb-3">Top Products</h5>
            {data.popular_products.length === 0 ? (
              <p className="text-muted small mb-0">No product sales recorded yet.</p>
            ) : (
              <div className="d-flex flex-column gap-3">
                {data.popular_products.map((prod) => (
                  <div key={prod.product_id || prod.name} className="d-flex align-items-center justify-content-between gap-2">
                    <div className="d-flex align-items-center gap-2 min-width-0">
                      <TopProductAvatar product={prod} />
                      <div className="fw-semibold small text-truncate">{prod.name}</div>
                    </div>
                    <div className="fw-bold mono-num small text-muted text-nowrap">
                      {prod.units_sold} sold
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Payment Breakdown + Finances Summary */}
      <div className="row g-3">
        <div className="col-lg-5">
          <div className="bizpoa-card p-4 h-100">
            <h6 className="fw-bold mb-3">Cash vs M-Pesa Breakdown</h6>
            <PaymentMethodChart data={data.payment_method_performance} />
          </div>
        </div>

        <div className="col-lg-7">
          <div className="bizpoa-card p-4 h-100">
            <h6 className="fw-bold mb-3">Profit &amp; Expense Breakdown</h6>
            <div className="row g-2">
              {[
                { label: 'Gross Sales', value: formatMoney(data.finances?.gross_sales) },
                { label: 'Cost of Goods', value: formatMoney(data.finances?.cogs) },
                { label: 'Expenses', value: formatMoney(data.finances?.total_expenses) },
                { label: 'Net Profit', value: formatMoney(data.finances?.net_profit), highlight: true },
              ].map((item) => (
                <div key={item.label} className="col-6 col-md-3">
                  <div
                    className="p-3 rounded-3 h-100"
                    style={{ backgroundColor: item.highlight ? '#CCFBF1' : '#F8FAFC' }}
                  >
                    <small className="text-muted d-block" style={{ fontSize: '0.72rem' }}>
                      {item.label}
                    </small>
                    <span className={`fw-bold mono-num small ${item.highlight ? 'text-primary' : 'text-dark'}`}>
                      {item.value}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default ReportsPage;
