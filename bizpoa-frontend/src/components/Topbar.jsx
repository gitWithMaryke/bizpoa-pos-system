import { useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api';
import { usePos } from '../context/PosContext';

function Topbar({ onToggleSidebar }) {
  const {
    settings,
    shops,
    activeShopId,
    switchShop,
    user,
    logout,
    activeShift,
    setActiveShift,
    lowStockCount,
    isOnline,
  } = usePos();

  const [showNotifMenu, setShowNotifMenu] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showShopMenu, setShowShopMenu] = useState(false);
  const [showShiftModal, setShowShiftModal] = useState(false);
  const [cashierName, setCashierName] = useState(user?.username || 'admin');
  const [cashAmount, setCashAmount] = useState('0');
  const [savingShift, setSavingShift] = useState(false);

  const displayName = user?.username || 'Shopkeeper';
  const initials = displayName
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .toUpperCase()
    .slice(0, 2) || 'BP';

  const backendAdminUrl = (api.defaults.baseURL || 'http://127.0.0.1:8000/api/').replace(/\/api\/?$/, '/admin/');

  const roleLabel = user?.is_superuser
    ? 'Super Admin'
    : user?.is_staff
    ? 'Shop Manager'
    : 'Cashier';

  const handleShiftSubmit = async (e) => {
    e.preventDefault();
    setSavingShift(true);
    try {
      if (activeShift) {
        await api.post('shifts/end/', { closing_cash: cashAmount || 0 });
        setActiveShift(null);
      } else {
        const res = await api.post('shifts/start/', {
          cashier_name: cashierName || user?.username || 'Cashier',
          opening_cash: cashAmount || 0,
        });
        setActiveShift(res.data);
      }
      setShowShiftModal(false);
      setCashAmount('0');
    } catch (err) {
      console.error('Shift action failed:', err);
    } finally {
      setSavingShift(false);
    }
  };

  return (
    <>
      <header className="bizpoa-topbar no-print justify-content-between gap-2">
        <div className="d-flex align-items-center gap-2">
          <button
            type="button"
            className="btn btn-light border btn-sm d-sm-none rounded-3"
            onClick={onToggleSidebar}
            aria-label="Open navigation"
          >
            <i className="bi bi-list fs-5" />
          </button>
        </div>

        <div className="d-flex align-items-center gap-2 gap-md-3">
          {/* Active Shop Pill + Switcher (when user has multiple shops) */}
          <div className="position-relative d-none d-sm-block">
            <button
              type="button"
              className="btn btn-light border bg-white d-inline-flex align-items-center gap-2 px-3 py-1 rounded-3"
              style={{ borderColor: '#E2E8F0', fontSize: '0.84rem', fontWeight: 600, color: '#0F172A' }}
              onClick={() => shops.length > 1 && setShowShopMenu((prev) => !prev)}
            >
              <i className="bi bi-shop text-primary" />
              <span>{settings.shop_name || 'BizPoa POS'}</span>
              {settings.location ? <span className="text-muted fw-normal">— {settings.location}</span> : null}
              {shops.length > 1 && <i className="bi bi-chevron-down small text-muted" />}
            </button>

            {showShopMenu && shops.length > 1 && (
              <div
                className="position-absolute end-0 mt-2 bg-white border rounded-3 shadow py-1"
                style={{ minWidth: 220, zIndex: 1060, borderColor: '#E2E8F0' }}
              >
                <div className="px-3 py-1 text-uppercase text-muted fw-bold" style={{ fontSize: '0.66rem' }}>
                  Switch Shop
                </div>
                {shops.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className={`dropdown-item small fw-semibold py-1.5 px-3 d-flex justify-content-between align-items-center ${
                      s.id === activeShopId ? 'text-primary' : ''
                    }`}
                    onClick={() => {
                      switchShop(s.id);
                      setShowShopMenu(false);
                    }}
                  >
                    <span className="text-truncate">{s.name}</span>
                    {s.id === activeShopId && <i className="bi bi-check2 text-primary" />}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            className={`btn btn-sm rounded-pill px-2.5 d-none d-md-inline-flex align-items-center gap-1 ${
              activeShift ? 'btn-outline-primary' : 'btn-outline-secondary'
            }`}
            style={{ fontSize: '0.76rem' }}
            onClick={() => setShowShiftModal(true)}
          >
            <i className={`bi ${activeShift ? 'bi-record-circle-fill' : 'bi-clock-history'}`} />
            <span>{activeShift ? `Shift #${activeShift.id}` : 'Shift'}</span>
          </button>

          {/* Notification Bell */}
          <div className="position-relative">
            <button
              type="button"
              className="btn btn-light border-0 rounded-circle position-relative d-inline-flex align-items-center justify-content-center"
              style={{ width: 36, height: 36, backgroundColor: '#F8FAFC', color: '#0B2239' }}
              onClick={() => {
                setShowNotifMenu((prev) => !prev);
                setShowUserMenu(false);
              }}
              aria-label="Notifications"
            >
              <i className="bi bi-bell-fill" />
              {lowStockCount > 0 && (
                <span
                  className="position-absolute top-0 start-100 translate-middle badge rounded-pill"
                  style={{ backgroundColor: '#F59E0B', fontSize: '0.62rem' }}
                >
                  {lowStockCount}
                </span>
              )}
            </button>

            {showNotifMenu && (
              <div
                className="position-absolute end-0 mt-2 bg-white border rounded-3 shadow p-3"
                style={{ width: 260, zIndex: 1060, borderColor: '#E2E8F0' }}
              >
                <div className="d-flex justify-content-between align-items-center mb-2">
                  <span className="fw-bold small">Alerts</span>
                  <span className={`badge rounded-pill ${isOnline ? 'text-bg-success' : 'text-bg-warning'}`}>
                    {isOnline ? 'Online' : 'Offline'}
                  </span>
                </div>
                {lowStockCount > 0 ? (
                  <Link
                    to="/products"
                    onClick={() => setShowNotifMenu(false)}
                    className="d-block p-2 rounded-3 text-decoration-none small"
                    style={{ backgroundColor: '#FEF3C7', color: '#92400E' }}
                  >
                    <i className="bi bi-exclamation-triangle me-1" />
                    <strong>{lowStockCount}</strong> product(s) running low on stock.
                  </Link>
                ) : (
                  <div className="small text-muted">All stock levels are healthy.</div>
                )}
              </div>
            )}
          </div>

          {/* User Profile Dropdown */}
          <div className="position-relative">
            <button
              type="button"
              className="btn btn-link text-decoration-none p-0 d-inline-flex align-items-center gap-2"
              style={{ color: '#0F172A' }}
              onClick={() => {
                setShowUserMenu((prev) => !prev);
                setShowNotifMenu(false);
              }}
            >
              <span
                className="rounded-circle d-inline-flex align-items-center justify-content-center fw-bold text-white"
                style={{
                  width: 34,
                  height: 34,
                  backgroundColor: '#0B2239',
                  fontSize: '0.78rem',
                }}
              >
                {initials}
              </span>
              <span className="fw-semibold small d-none d-sm-inline">{displayName}</span>
              <i className="bi bi-chevron-down small text-muted" />
            </button>

            {showUserMenu && (
              <div
                className="position-absolute end-0 mt-2 bg-white border rounded-3 shadow py-2"
                style={{ minWidth: 205, zIndex: 1060, borderColor: '#E2E8F0' }}
              >
                <div className="px-3 py-1 border-bottom mb-1">
                  <div className="fw-bold small">{displayName}</div>
                  <div className="text-muted" style={{ fontSize: '0.72rem' }}>
                    {roleLabel}
                  </div>
                </div>
                <button
                  type="button"
                  className="dropdown-item small py-1.5 px-3"
                  onClick={() => {
                    setShowUserMenu(false);
                    setShowShiftModal(true);
                  }}
                >
                  <i className="bi bi-clock-history me-2" />
                  {activeShift ? `Close Shift #${activeShift.id}` : 'Start Shift'}
                </button>
                {user?.is_staff && (
                  <a
                    href={backendAdminUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="dropdown-item small py-1.5 px-3"
                    onClick={() => setShowUserMenu(false)}
                  >
                    <i className="bi bi-shield-lock me-2" />
                    Shop Backend Admin
                  </a>
                )}
                <button
                  type="button"
                  className="dropdown-item small py-1.5 px-3 text-danger"
                  onClick={() => {
                    setShowUserMenu(false);
                    logout();
                  }}
                >
                  <i className="bi bi-box-arrow-left me-2" />
                  Logout
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Shift Modal */}
      {showShiftModal && (
        <div className="modal d-block" tabIndex="-1" style={{ backgroundColor: 'rgba(11,34,57,0.5)' }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content rounded-4 border-0 shadow">
              <div className="modal-header border-0 pb-0">
                <h5 className="modal-title fw-bold">
                  {activeShift ? `Close Shift #${activeShift.id}` : 'Start Cashier Shift'}
                </h5>
                <button type="button" className="btn-close" onClick={() => setShowShiftModal(false)} />
              </div>
              <form onSubmit={handleShiftSubmit}>
                <div className="modal-body">
                  {activeShift ? (
                    <p className="text-muted small mb-3">
                      Active cashier: <strong>{activeShift.cashier_name}</strong>. Opening cash:{' '}
                      <strong>KES {activeShift.opening_cash}</strong>.
                    </p>
                  ) : (
                    <div className="mb-3">
                      <label className="form-label small fw-semibold">Cashier Name</label>
                      <input
                        type="text"
                        className="form-control"
                        value={cashierName}
                        onChange={(e) => setCashierName(e.target.value)}
                        required
                      />
                    </div>
                  )}
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">
                      {activeShift ? 'Closing Cash Drawer (KES)' : 'Opening Cash Drawer (KES)'}
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      className="form-control"
                      value={cashAmount}
                      onChange={(e) => setCashAmount(e.target.value)}
                      required
                    />
                  </div>
                </div>
                <div className="modal-footer border-0 pt-0">
                  <button type="button" className="btn btn-light" onClick={() => setShowShiftModal(false)}>
                    Cancel
                  </button>
                  <button type="submit" className={`btn ${activeShift ? 'btn-danger' : 'btn-primary'}`} disabled={savingShift}>
                    {savingShift ? 'Saving...' : activeShift ? 'End Shift' : 'Start Shift'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default Topbar;
