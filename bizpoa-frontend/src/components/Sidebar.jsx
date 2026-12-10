import { NavLink, useLocation } from 'react-router-dom';
import { usePos } from '../context/PosContext';

function Sidebar({ isOpen, onClose, onOpenLogin }) {
  const location = useLocation();
  const { lowStockCount, user, logout } = usePos();

  const navItems = [
    { to: '/dashboard', icon: 'bi-house-door-fill', label: 'Dashboard' },
    { to: '/sales', icon: 'bi-cart3', label: 'Sales' },
    { to: '/products', icon: 'bi-box-seam', label: 'Products', badge: lowStockCount },
    { to: '/receiving', icon: 'bi-box-arrow-in-down', label: 'Stock Receiving' },
    { to: '/suppliers', icon: 'bi-truck', label: 'Suppliers' },
    { to: '/customers', icon: 'bi-people-fill', label: 'Customers' },
    {
      to: '/loans',
      icon: 'bi-coin',
      label: 'Loans',
      matchPaths: ['/loans', '/repayments'],
    },
    { to: '/reports', icon: 'bi-bar-chart-line-fill', label: 'Reports' },
    { to: '/settings', icon: 'bi-gear-fill', label: 'Settings' },
  ];

  return (
    <>
      {isOpen && <div className="bizpoa-sidebar-backdrop d-sm-none" onClick={onClose} />}
      <aside className={`bizpoa-sidebar no-print ${isOpen ? 'open' : ''}`} aria-label="Sidebar Navigation">
        {/* Brand Header — No paybill detail below BizPoa POS */}
        <div className="bizpoa-brand">
          <div className="bizpoa-brand-icon">
            <i className="bi bi-cart3" />
          </div>
          <h1 className="bizpoa-brand-title">BizPoa POS</h1>
          <button
            type="button"
            className="btn btn-link text-white ms-auto p-0 d-sm-none"
            onClick={onClose}
            aria-label="Close navigation"
          >
            <i className="bi bi-x-lg" />
          </button>
        </div>

        {/* Navigation Links matching exact attached images */}
        <nav className="bizpoa-nav-list">
          {navItems.map((item) => {
            const customActive = item.matchPaths
              ? item.matchPaths.some((p) => location.pathname.startsWith(p))
              : undefined;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={onClose}
                className={({ isActive }) =>
                  `bizpoa-nav-item ${(customActive ?? isActive) ? 'active' : ''}`
                }
              >
                <span className="d-flex align-items-center gap-2">
                  <i className={`bi ${item.icon}`} />
                  <span>{item.label}</span>
                </span>
                {Boolean(item.badge && item.badge > 0) && (
                  <span
                    className="badge rounded-pill"
                    style={{ backgroundColor: '#F59E0B', color: '#FFFFFF', fontSize: '0.68rem' }}
                  >
                    {item.badge}
                  </span>
                )}
              </NavLink>
            );
          })}

          <button
            type="button"
            className="bizpoa-nav-item mt-1"
            onClick={() => {
              onClose?.();
              if (user) {
                logout();
              } else {
                onOpenLogin?.();
              }
            }}
          >
            <span className="d-flex align-items-center gap-2">
              <i className="bi bi-box-arrow-left" />
              <span>{user ? 'Logout' : 'Logout'}</span>
            </span>
          </button>
        </nav>
      </aside>
    </>
  );
}

export default Sidebar;
