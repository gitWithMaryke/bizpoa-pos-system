import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api from '../services/api';
import { usePos } from '../context/PosContext';

function RepaymentsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { formatMoney, shopVersion } = usePos();
  const [loans, setLoans] = useState([]);
  const [selectedLoanId, setSelectedLoanId] = useState(searchParams.get('loanId') || '');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const todayStr = new Date().toISOString().slice(0, 10);
  const [form, setForm] = useState({
    amount_paid: '',
    payment_date: todayStr,
    payment_method: 'cash',
    notes: '',
  });

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 2600);
  };

  const loadLoans = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('loans/');
      setLoans(res.data);
      if (!selectedLoanId && res.data.length > 0) {
        const firstUnpaid = res.data.find((l) => l.status !== 'paid') || res.data[0];
        setSelectedLoanId(String(firstUnpaid.id));
      }
    } catch (err) {
      console.error('Failed to load loans:', err);
    } finally {
      setLoading(false);
    }
  }, [selectedLoanId]);

  useEffect(() => {
    loadLoans();
  }, [loadLoans, shopVersion]);

  useEffect(() => {
    const qId = searchParams.get('loanId');
    if (qId) setSelectedLoanId(qId);
  }, [searchParams]);

  const activeLoan = loans.find((l) => String(l.id) === String(selectedLoanId)) || null;

  const handleRecordRepayment = async (e) => {
    e.preventDefault();
    if (!activeLoan) return;
    setSaving(true);
    setErrorMsg('');
    try {
      await api.post(`loans/${activeLoan.id}/repayments/`, form);
      setForm({ amount_paid: '', payment_date: todayStr, payment_method: 'cash', notes: '' });
      await loadLoans();
      showToast('Repayment recorded & loan balance updated!');
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || 'Failed to record repayment.');
    } finally {
      setSaving(false);
    }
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

      {/* Header matching Screenshot 5 */}
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
        <div className="d-flex align-items-center gap-2">
          <Link to="/loans" className="btn btn-light border btn-sm rounded-3" title="Back to Loans">
            <i className="bi bi-arrow-left" />
          </Link>
          <div>
            <h3 className="fw-bold mb-0" style={{ color: '#0F172A' }}>
              Record Repayment
            </h3>
            <small className="text-muted">Update a full or partial loan payment</small>
          </div>
        </div>

        <div style={{ minWidth: 250 }}>
          <select
            className="form-select form-select-sm fw-semibold"
            value={selectedLoanId}
            onChange={(e) => {
              setSelectedLoanId(e.target.value);
              setSearchParams({ loanId: e.target.value });
            }}
          >
            {loans.length === 0 ? (
              <option value="">No loans available</option>
            ) : (
              loans.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.customer_name} — {formatMoney(l.amount)} ({l.status})
                </option>
              ))
            )}
          </select>
        </div>
      </div>

      {loading && loans.length === 0 ? (
        <div className="bizpoa-card p-5 text-center text-muted">Loading loan details...</div>
      ) : !activeLoan ? (
        <div className="bizpoa-card p-5 text-center text-muted">
          No loans found. Record a loan on the <Link to="/loans">Loans</Link> page first.
        </div>
      ) : (
        <div className="row g-3 align-items-start">
          {/* Left: Loan Details Card */}
          <div className="col-lg-6">
            <div className="bizpoa-card p-4">
              <h5 className="fw-bold mb-3 pb-2 border-bottom">Loan Details</h5>
              <div className="d-flex flex-column gap-2.5 small">
                <div className="d-flex justify-content-between">
                  <span className="text-muted">Customer:</span>
                  <span className="fw-bold text-dark">{activeLoan.customer_name}</span>
                </div>
                <div className="d-flex justify-content-between">
                  <span className="text-muted">Amount Lent:</span>
                  <span className="fw-bold mono-num">{formatMoney(activeLoan.amount)}</span>
                </div>
                <div className="d-flex justify-content-between">
                  <span className="text-muted">Amount Paid:</span>
                  <span className="fw-semibold mono-num text-primary">{formatMoney(activeLoan.amount_paid)}</span>
                </div>
                <div className="d-flex justify-content-between">
                  <span className="text-muted">Date Lent:</span>
                  <span className="mono-num fw-semibold">{activeLoan.date_lent}</span>
                </div>
                <div className="d-flex justify-content-between">
                  <span className="text-muted">Due Date:</span>
                  <span className="mono-num fw-semibold">{activeLoan.due_date}</span>
                </div>
                <div className="d-flex justify-content-between pt-2 border-top">
                  <span className="text-muted fw-semibold">Outstanding:</span>
                  <span
                    className="fw-bold mono-num fs-6"
                    style={{ color: Number(activeLoan.outstanding_amount) > 0 ? '#DC2626' : '#15803D' }}
                  >
                    {formatMoney(activeLoan.outstanding_amount)}
                  </span>
                </div>
              </div>

              <div
                className="mt-3 p-2.5 rounded-3 d-flex align-items-center gap-2 small fw-medium"
                style={{ backgroundColor: '#DCFCE7', color: '#15803D' }}
              >
                <i className="bi bi-check-circle-fill" />
                <span>Repayment will update the customer&apos;s balance immediately.</span>
              </div>

              {(activeLoan.repayments || []).length > 0 && (
                <div className="mt-3 pt-3 border-top">
                  <h6 className="fw-bold small text-uppercase text-muted mb-2">Repayment History</h6>
                  <div className="d-flex flex-column gap-2">
                    {activeLoan.repayments.map((rep) => (
                      <div key={rep.id} className="p-2 rounded-3 bg-light d-flex justify-content-between align-items-center small">
                        <div>
                          <span className="fw-bold mono-num text-primary">{formatMoney(rep.amount_paid)}</span>
                          <span className="text-muted ms-2 text-uppercase">({rep.payment_method})</span>
                          {rep.notes ? <div className="text-muted" style={{ fontSize: '0.73rem' }}>{rep.notes}</div> : null}
                        </div>
                        <span className="mono-num text-muted">{rep.payment_date}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right: Enter Repayment Card */}
          <div className="col-lg-6">
            <div className="bizpoa-card p-4">
              <h5 className="fw-bold mb-3 pb-2 border-bottom">Enter Repayment</h5>
              {errorMsg && <div className="alert alert-danger py-2 small">{errorMsg}</div>}
              <form onSubmit={handleRecordRepayment} className="d-flex flex-column gap-3">
                <div>
                  <label className="form-label small fw-semibold mb-1">Amount Paid (KES) *</label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    className="form-control mono-num"
                    placeholder="e.g. 2000"
                    value={form.amount_paid}
                    onChange={(e) => setForm({ ...form, amount_paid: e.target.value })}
                    required
                  />
                </div>

                <div className="row g-2">
                  <div className="col-md-6">
                    <label className="form-label small fw-semibold mb-1">Payment Date *</label>
                    <input
                      type="date"
                      className="form-control mono-num"
                      value={form.payment_date}
                      onChange={(e) => setForm({ ...form, payment_date: e.target.value })}
                      required
                    />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label small fw-semibold mb-1">Method</label>
                    <select
                      className="form-select"
                      value={form.payment_method}
                      onChange={(e) => setForm({ ...form, payment_method: e.target.value })}
                    >
                      <option value="cash">Cash</option>
                      <option value="mpesa">M-Pesa</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="form-label small fw-semibold mb-1">Notes (Optional)</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="e.g. Partial payment"
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  />
                </div>

                <button
                  type="submit"
                  className="btn btn-primary fw-semibold py-2.5"
                  disabled={saving || activeLoan.status === 'paid'}
                >
                  <i className="bi bi-check2-circle me-1" />
                  {activeLoan.status === 'paid' ? 'Loan Already Paid' : saving ? 'Saving...' : 'Save Repayment'}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default RepaymentsPage;
