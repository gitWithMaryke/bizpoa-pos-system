import { NavLink } from 'react-router-dom';
import { usePos } from '../context/PosContext';

function FooterNav() {
  const { lowStockCount } = usePos();

  const tabs = [
    { to: '/dashboard', icon: 'bi-grid-1x2', activeIcon: 'bi-grid-1x2-fill', label: 'Dashboard' },
    { to: '/shop', icon: 'bi-cart3', activeIcon: 'bi-cart-fill', label: 'Sell' },
    { to: '/stock', icon: 'bi-box-seam', activeIcon: 'bi-box-seam-fill', label: 'Stock', badge: lowStockCount },
    { to: '/sales', icon: 'bi-bar-chart', activeIcon: 'bi-bar-chart-fill', label: 'Sales' },
    { to: '/settings', icon: 'bi-gear', activeIcon: 'bi-gear-fill', label: 'Setup' },
  ];

  return (
    <footer className="bizpoa-footer-nav no-print" aria-label="Primary navigation">
      <nav className="bizpoa-footer-inner">
        {tabs.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            className={({ isActive }) => `bizpoa-footer-link ${isActive ? 'active' : ''}`}
          >
            {({ isActive }) => (
              <>
                <div className="position-relative d-inline-flex align-items-center justify-content-center">
                  <i className={`bi ${isActive ? tab.activeIcon : tab.icon}`} />
                  {Boolean(tab.badge && tab.badge > 0) && (
                    <span
                      className="position-absolute badge rounded-pill text-white"
                      style={{
                        top: -5,
                        right: -12,
                        backgroundColor: '#d97706',
                        fontSize: '0.62rem',
                        padding: '0.16rem 0.38rem',
                      }}
                    >
                      {tab.badge}
                    </span>
                  )}
                </div>
                <span>{tab.label}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </footer>
  );
}

export default FooterNav;
