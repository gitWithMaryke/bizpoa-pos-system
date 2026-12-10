import { useCallback, useEffect, useState } from 'react';
import api from '../services/api';
import { usePos } from '../context/PosContext';

function SettingsPage() {
  const { settings, setSettings, refreshContext, shopVersion } = usePos();
  const [form, setForm] = useState(settings);
  const [mpesaLogs, setMpesaLogs] = useState([]);
  const [savedMsg, setSavedMsg] = useState('');

  // Safaricom Daraja STK Push tester
  const [testPhone, setTestPhone] = useState('');
  const [testAmount, setTestAmount] = useState('1');
  const [stkResult, setStkResult] = useState('');
  const [sendingStk, setSendingStk] = useState(false);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const loadMpesaLogs = useCallback(async () => {
    try {
      const res = await api.get('mpesa/payments/');
      setMpesaLogs(res.data);
    } catch (err) {
      console.error('Failed to load M-Pesa logs:', err);
    }
  }, []);

  useEffect(() => {
    loadMpesaLogs();
  }, [loadMpesaLogs, shopVersion]);

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSavedMsg('');
    try {
      const res = await api.patch('settings/', form);
      setSettings(res.data);
      await refreshContext();
      setSavedMsg('BizPoa POS settings saved.');
    } catch (err) {
      console.error('Failed to save settings:', err);
    }
  };

  const handleTestStk = async (e) => {
    e.preventDefault();
    setSendingStk(true);
    setStkResult('');
    try {
      const res = await api.post('mpesa/stk-push/', {
        phone_number: testPhone,
        amount: testAmount,
        customer_name: 'Daraja Test',
      });
      setStkResult(
        `STK Sent! CheckoutRequestID: ${res.data.daraja?.checkout_request_id || 'N/A'} — ${
          res.data.daraja?.customer_message || 'Check phone'
        }`
      );
      await loadMpesaLogs();
    } catch (err) {
      setStkResult(err.response?.data?.detail || 'Failed to send Daraja STK Push.');
    } finally {
      setSendingStk(false);
    }
  };

  return (
    <div className="d-flex flex-column gap-3">
      <div>
        <h3 className="fw-bold mb-0" style={{ color: '#0F172A' }}>
          Settings
        </h3>
        <small className="text-muted">Manage shop configuration, tax, receipts, and Safaricom M-Pesa Daraja STK Push</small>
      </div>

      <div className="row g-3">
        <div className="col-lg-6">
          <div className="bizpoa-card p-4 h-100">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h6 className="fw-bold mb-0">Shop Configuration</h6>
              <span className="badge rounded-pill border bg-light text-dark mono-num">KES</span>
            </div>
            {savedMsg && (
              <div className="alert py-2 small border-0" style={{ backgroundColor: '#CCFBF1', color: '#0F766E' }}>
                {savedMsg}
              </div>
            )}
            <form onSubmit={handleSaveSettings}>
              <div className="mb-3">
                <label className="form-label small fw-semibold">Shop Name</label>
                <input
                  type="text"
                  className="form-control form-control-sm"
                  value={form.shop_name || ''}
                  onChange={(e) => setForm({ ...form, shop_name: e.target.value })}
                />
              </div>
              <div className="mb-3">
                <label className="form-label small fw-semibold">Location / Branch</label>
                <input
                  type="text"
                  className="form-control form-control-sm"
                  placeholder="e.g. Thika"
                  value={form.location || ''}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                />
              </div>
              <div className="mb-3">
                <label className="form-label small fw-semibold">Tagline</label>
                <input
                  type="text"
                  className="form-control form-control-sm"
                  value={form.shop_tagline || ''}
                  onChange={(e) => setForm({ ...form, shop_tagline: e.target.value })}
                />
              </div>
              <div className="row g-2 mb-3">
                <div className="col-md-6">
                  <label className="form-label small fw-semibold">Tax Rate (%)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    className="form-control form-control-sm mono-num"
                    value={form.tax_rate || '0'}
                    onChange={(e) => setForm({ ...form, tax_rate: e.target.value })}
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label small fw-semibold">Low Stock Alert</label>
                  <input
                    type="number"
                    min="1"
                    className="form-control form-control-sm mono-num"
                    value={form.low_stock_threshold || 5}
                    onChange={(e) => setForm({ ...form, low_stock_threshold: Number(e.target.value) })}
                  />
                </div>
              </div>
              <div className="row g-2 mb-3">
                <div className="col-md-6">
                  <label className="form-label small fw-semibold">M-Pesa Type</label>
                  <select
                    className="form-select form-select-sm"
                    value={form.mpesa_transaction_type || 'CustomerPayBillOnline'}
                    onChange={(e) => setForm({ ...form, mpesa_transaction_type: e.target.value })}
                  >
                    <option value="CustomerPayBillOnline">Paybill</option>
                    <option value="CustomerBuyGoodsOnline">Buy Goods Till</option>
                  </select>
                </div>
                <div className="col-md-6">
                  <label className="form-label small fw-semibold">Paybill / Shortcode</label>
                  <input
                    type="text"
                    className="form-control form-control-sm mono-num"
                    value={form.mpesa_paybill || ''}
                    onChange={(e) => setForm({ ...form, mpesa_paybill: e.target.value })}
                  />
                </div>
              </div>
              <div className="mb-3">
                <label className="form-label small fw-semibold">Buy Goods Till Number (Optional)</label>
                <input
                  type="text"
                  className="form-control form-control-sm mono-num"
                  placeholder="e.g. 5012345"
                  value={form.mpesa_till_number || ''}
                  onChange={(e) => setForm({ ...form, mpesa_till_number: e.target.value })}
                />
              </div>
              <button type="submit" className="btn btn-primary btn-sm px-4 fw-semibold">
                Save Setup
              </button>
            </form>
          </div>
        </div>

        <div className="col-lg-6">
          <div className="bizpoa-card p-4 h-100">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <h6 className="fw-bold mb-0">Safaricom Daraja STK Push</h6>
              <span className="badge rounded-pill" style={{ backgroundColor: '#CCFBF1', color: '#0F766E' }}>
                Safaricom API
              </span>
            </div>
            <p className="text-muted small">
              Powered by <code>django-daraja</code> (Shortcode {form.mpesa_paybill || '174379'}).
            </p>
            {stkResult && <div className="alert alert-info py-2 small">{stkResult}</div>}
            <form onSubmit={handleTestStk} className="row g-2 align-items-end mb-4">
              <div className="col-md-6">
                <label className="form-label small fw-semibold">Phone Number</label>
                <input
                  type="tel"
                  className="form-control form-control-sm mono-num"
                  placeholder="0712345678"
                  value={testPhone}
                  onChange={(e) => setTestPhone(e.target.value)}
                  required
                />
              </div>
              <div className="col-md-3">
                <label className="form-label small fw-semibold">Amount (KES)</label>
                <input
                  type="number"
                  min="1"
                  className="form-control form-control-sm mono-num"
                  value={testAmount}
                  onChange={(e) => setTestAmount(e.target.value)}
                  required
                />
              </div>
              <div className="col-md-3">
                <button type="submit" className="btn btn-primary btn-sm w-100 fw-semibold" disabled={sendingStk}>
                  {sendingStk ? 'Sending...' : 'STK Push'}
                </button>
              </div>
            </form>

            <h6 className="fw-bold small text-uppercase text-muted">Recent Safaricom M-Pesa Logs</h6>
            <div className="table-responsive" style={{ maxHeight: 260 }}>
              <table className="table table-sm align-middle small mb-0">
                <thead className="table-light">
                  <tr>
                    <th>Phone</th>
                    <th>Amount</th>
                    <th>Status</th>
                    <th>Receipt / Checkout ID</th>
                  </tr>
                </thead>
                <tbody>
                  {mpesaLogs.length === 0 ? (
                    <tr>
                      <td colSpan="4" className="text-center text-muted py-3">
                        No M-Pesa logs yet.
                      </td>
                    </tr>
                  ) : (
                    mpesaLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="mono-num">{log.phone_number}</td>
                        <td className="mono-num">KES {log.amount}</td>
                        <td>
                          <span
                            className="badge rounded-pill"
                            style={{
                              backgroundColor:
                                log.status === 'Paid' ? '#DCFCE7' : log.status === 'Pending' ? '#FEF3C7' : '#FEE2E2',
                              color:
                                log.status === 'Paid' ? '#15803D' : log.status === 'Pending' ? '#D97706' : '#DC2626',
                            }}
                          >
                            {log.status}
                          </span>
                        </td>
                        <td className="text-muted text-truncate mono-num" style={{ maxWidth: 160 }}>
                          {log.mpesa_receipt_number || log.checkout_request_id || '-'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default SettingsPage;
