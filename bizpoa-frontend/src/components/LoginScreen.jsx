import { useState } from 'react';
import api from '../services/api';
import { usePos } from '../context/PosContext';

function LoginScreen() {
  const { login, authNotice } = usePos();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const backendAdminUrl = (api.defaults.baseURL || 'http://127.0.0.1:8000/api/').replace(/\/api\/?$/, '/admin/');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await login(username, password);
    } catch (err) {
      setError(err.response?.data?.detail || 'Invalid username or password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="min-vh-100 d-flex align-items-center justify-content-center p-3"
      style={{ backgroundColor: '#F1F5F9' }}
    >
      <div className="bizpoa-card p-4 p-md-5 shadow-sm w-100" style={{ maxWidth: 420 }}>
        <div className="d-flex align-items-center gap-3 mb-4">
          <div
            className="rounded-3 d-flex align-items-center justify-content-center text-white"
            style={{ width: 46, height: 46, backgroundColor: '#0D9488', fontSize: '1.3rem' }}
          >
            <i className="bi bi-cart3" />
          </div>
          <div>
            <h4 className="fw-bold mb-0" style={{ color: '#0F172A' }}>
              BizPoa POS
            </h4>
            <small className="text-muted">Sign in to your shop account</small>
          </div>
        </div>

        {authNotice && (
          <div className="alert py-2 small border-0 mb-3" style={{ backgroundColor: '#CCFBF1', color: '#0F766E' }}>
            <i className="bi bi-check-circle me-1" />
            {authNotice}
          </div>
        )}

        {error && <div className="alert alert-danger py-2 small mb-3">{error}</div>}

        <form onSubmit={handleSubmit}>
          <div className="mb-3">
            <label className="form-label small fw-semibold">Username or Email</label>
            <input
              type="text"
              className="form-control"
              placeholder="e.g. verom"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              autoFocus
            />
          </div>

          <div className="mb-4">
            <label className="form-label small fw-semibold">Password</label>
            <input
              type="password"
              className="form-control"
              placeholder="Enter password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          <button type="submit" className="btn btn-primary w-100 py-2 fw-semibold" disabled={loading}>
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <div className="text-center mt-4 pt-3 border-top">
          <a
            href={backendAdminUrl}
            target="_blank"
            rel="noreferrer"
            className="small text-muted text-decoration-none"
          >
            <i className="bi bi-shield-lock me-1" />
            Open Backend Shop Admin Portal
          </a>
        </div>
      </div>
    </div>
  );
}

export default LoginScreen;
