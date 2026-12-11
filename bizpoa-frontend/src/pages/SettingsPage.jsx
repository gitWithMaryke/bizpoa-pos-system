import { useCallback, useEffect, useState } from 'react';
import api from '../services/api';
import { usePos } from '../context/PosContext';

function SettingsPage() {
  const { settings, setSettings, shops, activeShopId, switchShop, user, refreshContext, shopVersion } = usePos();
  const [form, setForm] = useState(settings);
  const [mpesaLogs, setMpesaLogs] = useState([]);
  const [savedMsg, setSavedMsg] = useState('');

  // Safaricom Daraja STK Push tester
  const [testPhone, setTestPhone] = useState('');
  const [testAmount, setTestAmount] = useState('1');
  const [stkResult, setStkResult] = useState('');
  const [sendingStk, setSendingStk] = useState(false);

  // Super-Admin: Create New Shop & Owner Account
  const [newShop, setNewShop] = useState({
    shop_name: '',
    location: '',
    phone: '',
    mpesa_paybill: '174379',
    mpesa_till_number: '',
    username: '',
    password: '',
  });
  const [creatingShop, setCreatingShop] = useState(false);
  const [shopMsg, setShopMsg] = useState('');
  const [shopError, setShopError] = useState('');

  const backendAdminUrl = (api.defaults.baseURL || 'http://127.0.0.1:8000/api/').replace(/\/api\/?$/, '/admin/');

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

  const handleCreateShopAccount = async (e) => {
    e.preventDefault();
    setCreatingShop(true);
    setShopMsg('');
    setShopError('');
    try {
      const res = await api.post('shops/create-account/', newShop);
      setShopMsg(
        `Created shop "${res.data.shop.name}" with shop-only backend & frontend account "${res.data.user.username}".`
      );
      setNewShop({
        shop_name: '',
        location: '',
        phone: '',
        mpesa_paybill: '174379',
        mpesa_till_number: '',
        username: '',
        password: '',
      });
      await refreshContext();
    } catch (err) {
      setShopError(err.response?.data?.detail || 'Could not create shop account.');
    } finally {
      setCreatingShop(false);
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

      {/* Shops & Accounts */}
      <div className="bizpoa-card p-4">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <div>
            <h6 className="fw-bold mb-0">Shops &amp; Backend Access</h6>
            <small className="text-muted">
              Each shop owner can sign in on the frontend and open their shop-only Backend Admin portal (super-admin tools are disabled for shop accounts).
            </small>
          </div>
          {user?.is_staff && (
            <a
              href={backendAdminUrl}
              target="_blank"
              rel="noreferrer"
              className="btn btn-outline-primary btn-sm rounded-pill px-3 fw-semibold"
            >
              <i className="bi bi-shield-lock me-1" /> Open Backend Admin
            </a>
          )}
        </div>

        {shops.length > 0 && (
          <div className="d-flex flex-wrap gap-2 mb-3">
            {shops.map((s) => (
              <button
                key={s.id}
                type="button"
                className={`btn btn-sm rounded-pill px-3 fw-semibold ${
                  s.id === activeShopId ? 'btn-primary' : 'btn-light border'
                }`}
                onClick={() => switchShop(s.id)}
              >
                {s.name} {s.owner_username ? `(${s.owner_username})` : ''}
              </button>
            ))}
          </div>
        )}

        {user?.is_superuser ? (
          <form onSubmit={handleCreateShopAccount} className="border-top pt-3">
            <h6 className="fw-bold small text-uppercase text-muted mb-3">Register New Shop &amp; Owner Account</h6>
            {shopMsg && (
              <div className="alert py-2 small border-0" style={{ backgroundColor: '#CCFBF1', color: '#0F766E' }}>
                {shopMsg}
              </div>
            )}
            {shopError && <div className="alert alert-danger py-2 small">{shopError}</div>}
            <div className="row g-2">
              <div className="col-md-4">
                <label className="form-label small fw-semibold">Shop Name</label>
                <input
                  type="text"
                  className="form-control form-control-sm"
                  placeholder="e.g. Verom Mini-Mart"
                  value={newShop.shop_name}
                  onChange={(e) => setNewShop({ ...newShop, shop_name: e.target.value })}
                  required
                />
              </div>
              <div className="col-md-4">
                <label className="form-label small fw-semibold">Location</label>
                <input
                  type="text"
                  className="form-control form-control-sm"
                  placeholder="e.g. Thika"
                  value={newShop.location}
                  onChange={(e) => setNewShop({ ...newShop, location: e.target.value })}
                />
              </div>
              <div className="col-md-4">
                <label className="form-label small fw-semibold">Shop Phone</label>
                <input
                  type="tel"
                  className="form-control form-control-sm mono-num"
                  placeholder="0722000111"
                  value={newShop.phone}
                  onChange={(e) => setNewShop({ ...newShop, phone: e.target.value })}
                />
              </div>
              <div className="col-md-3">
                <label className="form-label small fw-semibold">Owner Username</label>
                <input
                  type="text"
                  className="form-control form-control-sm"
                  placeholder="e.g. verom"
                  value={newShop.username}
                  onChange={(e) => setNewShop({ ...newShop, username: e.target.value })}
                  required
                />
              </div>
              <div className="col-md-3">
                <label className="form-label small fw-semibold">Owner Password</label>
                <input
                  type="password"
                  className="form-control form-control-sm"
                  placeholder="Minimum 6 chars"
                  value={newShop.password}
                  onChange={(e) => setNewShop({ ...newShop, password: e.target.value })}
                  required
                />
              </div>
              <div className="col-md-3">
                <label className="form-label small fw-semibold">M-Pesa Paybill</label>
                <input
                  type="text"
                  className="form-control form-control-sm mono-num"
                  value={newShop.mpesa_paybill}
                  onChange={(e) => setNewShop({ ...newShop, mpesa_paybill: e.target.value })}
                />
              </div>
              <div className="col-md-3">
                <label className="form-label small fw-semibold">Buy Goods Till (Optional)</label>
                <input
                  type="text"
                  className="form-control form-control-sm mono-num"
                  placeholder="e.g. 5012345"
                  value={newShop.mpesa_till_number}
                  onChange={(e) => setNewShop({ ...newShop, mpesa_till_number: e.target.value })}
                />
              </div>
            </div>
            <button type="submit" className="btn btn-primary btn-sm px-4 fw-semibold mt-3" disabled={creatingShop}>
              {creatingShop ? 'Creating...' : 'Create Shop & Owner Account'}
            </button>
          </form>
        ) : (
          <div className="p-3 rounded-3 small text-muted" style={{ backgroundColor: '#F8FAFC' }}>
            Signed in as a shop account. Only super-administrators can register additional shops.
          </div>
        )}
      </div>
    </div>
  );
}

export default SettingsPage;
