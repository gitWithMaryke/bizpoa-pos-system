import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import { usePos } from '../context/PosContext';

function LoansPage() {
  const navigate = useNavigate();
  const { formatMoney, shopVersion } = usePos();
  const [loans, setLoans] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [tab, setTab] = useState('all'); // 'all' | 'outstanding' | 'paid'
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toastMsg, setToastMsg] = useState('');

  const todayStr = new Date().toISOString().slice(0, 10);
  const [form, setForm] = useState({
    customer: '',
    loan_type: 'cash',
    amount: '',
    due_date: todayStr,
    notes: '',
  });

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 2600);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const statusParam = tab !== 'all' ? `?status=${tab}` : '';
      const [loansRes, custRes] = await Promise.all([
        api.get(`loans/${statusParam}`),
        api.get('customers/'),
      ]);
      setLoans(loansRes.data);
      setCustomers(custRes.data);
    } catch (err) {
      console.error('Failed to load loans:', err);
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    loadData();
  }, [loadData, shopVersion]);

  const handleSaveLoan = async (e) => {
    e.preventDefault();
    if (!form.customer || !form.amount) return;
    setSaving(true);
    try {
      await api.post('loans/', {
        customer: Number(form.customer),
        loan_type: form.loan_type,
        amount: form.amount,
        due_date: form.due_date,
        notes: form.notes,
      });
      setForm({ customer: '', loan_type: 'cash', amount: '', due_date: todayStr, notes: '' });
      await loadData();
      showToast('Loan recorded!');
    } catch (err) {
      console.error('Failed to record loan:', err);
    } finally {
      setSaving(false);
    }
  };

  const statusBadge = (st) => {
    if (st === 'paid') return { bg: '#DCFCE7', color: '#15803D', label: 'Paid' };
    if (st === 'partial') return { bg: '#DBEAFE', color: '#2563EB', label: 'Partial' };
    return { bg: '#FEF3C7', color: '#D97706', label: 'Pending' };
  };

  return (
    <div className="d-flex flex-column gap-3">
      {toastMsg && (
        <div
          className="position-fixed top-0 start-50 translate-middle-x mt-3 px-3 py-2 rounded-pill text-white fw-semibold shadow"
          style={{ backgroundColor: '#0B2239', fontSize: '0.82rem', zIndex: 1080 }}
        >
          {toastMsg}
        </div>
      )}

      {/* Header matching Screenshot 4 */}
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
        <div>
          <h3 className="fw-bold mb-0" style={{ color: '#0F172A' }}>
            Loans
          </h3>
          <small className="text-muted">Track money lent, goods on credit, and repayments</small>
        </div>

        <button
          type="button"
          className="btn btn-primary btn-sm rounded-3 fw-semibold px-3 py-2"
          onClick={() => document.getElementById('loan-customer-select')?.focus()}
        >
          <i className="bi bi-plus-lg me-1" /> Record Loan
        </button>
      </div>

      <div className="row g-3 align-items-start">
        {/* Left: Loans Tabs & Table */}
        <div className="col-lg-8">
          <div className="bizpoa-card p-3">
            <div className="d-flex border-bottom mb-3">
              {[
                { id: 'all', label: 'All Loans' },
                { id: 'outstanding', label: 'Pending Repayment' },
                { id: 'paid', label: 'Paid' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`bizpoa-tab-line ${tab === t.id ? 'active' : ''}`}
                  onClick={() => setTab(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="table-responsive">
              <table className="table table-hover align-middle small mb-0">
                <thead className="table-light">
                  <tr>
                    <th>Customer</th>
                    <th>Amount</th>
                    <th>Date Lent</th>
                    <th>Due Date</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan="6" className="text-center text-muted py-4">
                        Loading loans...
                      </td>
                    </tr>
                  ) : loans.length === 0 ? (
                    <tr>
                      <td colSpan="6" className="text-center text-muted py-4">
                        No loans found in this view.
                      </td>
                    </tr>
                  ) : (
                    loans.map((loan) => {
                      const badge = statusBadge(loan.status);
                      return (
                        <tr key={loan.id}>
                          <td>
                            <div className="fw-semibold text-dark">{loan.customer_name}</div>
                            {Number(loan.outstanding_amount) > 0 && loan.status === 'partial' && (
                              <small className="text-danger mono-num" style={{ fontSize: '0.72rem' }}>
                                Bal: {formatMoney(loan.outstanding_amount)}
                              </small>
                            )}
                          </td>
                          <td className="mono-num fw-semibold">{formatMoney(loan.amount)}</td>
                          <td className="mono-num">{loan.date_lent}</td>
                          <td className="mono-num">{loan.due_date}</td>
                          <td>
                            <span
                              className="badge rounded-pill px-2.5 py-1"
                              style={{ backgroundColor: badge.bg, color: badge.color }}
                            >
                              {badge.label}
                            </span>
                          </td>
                          <td>
                            <button
                              type="button"
                              className="btn btn-link btn-sm text-decoration-none p-0 fw-semibold"
                              style={{ color: '#2563EB' }}
                              onClick={() => navigate(`/repayments?loanId=${loan.id}`)}
                            >
                              View <i className="bi bi-chevron-right" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div
              className="mt-3 p-2.5 rounded-3 d-flex align-items-center gap-2 small"
              style={{ backgroundColor: '#EFF6FF', color: '#1E40AF' }}
            >
              <i className="bi bi-info-circle-fill" />
              <span>Use this section to record loans given to customers and track repayments.</span>
            </div>
          </div>
        </div>

        {/* Right: Record a Loan Form */}
        <div className="col-lg-4">
          <div className="bizpoa-card p-3">
            <h6 className="fw-bold mb-3">Record a Loan</h6>
            <form onSubmit={handleSaveLoan} className="d-flex flex-column gap-2.5">
              <div>
                <label className="form-label small fw-semibold mb-1">Customer *</label>
                <select
                  id="loan-customer-select"
                  className="form-select form-select-sm"
                  value={form.customer}
                  onChange={(e) => setForm({ ...form, customer: e.target.value })}
                  required
                >
                  <option value="">Select Customer</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.phone || c.masked_national_id})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="form-label small fw-semibold mb-1">Credit Type</label>
                <select
                  className="form-select form-select-sm"
                  value={form.loan_type}
                  onChange={(e) => setForm({ ...form, loan_type: e.target.value })}
                >
                  <option value="cash">Cash Loan</option>
                  <option value="goods">Goods on Credit</option>
                </select>
              </div>

              <div>
                <label className="form-label small fw-semibold mb-1">Amount (KES) *</label>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  className="form-control form-control-sm mono-num"
                  placeholder="Enter amount"
                  value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                  required
                />
              </div>

              <div>
                <label className="form-label small fw-semibold mb-1">Due Date *</label>
                <input
                  type="date"
                  className="form-control form-control-sm mono-num"
                  value={form.due_date}
                  onChange={(e) => setForm({ ...form, due_date: e.target.value })}
                  required
                />
              </div>

              <div>
                <label className="form-label small fw-semibold mb-1">Notes (Optional)</label>
                <textarea
                  rows="2"
                  className="form-control form-control-sm"
                  placeholder="e.g. Loan for school fees or groceries"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                />
              </div>

              <button type="submit" className="btn btn-primary btn-sm fw-semibold py-2 mt-1" disabled={saving}>
                <i className="bi bi-save me-1" />
                {saving ? 'Saving...' : 'Save Loan'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}

export default LoansPage;
