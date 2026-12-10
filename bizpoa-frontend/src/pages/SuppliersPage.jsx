import { useCallback, useEffect, useState } from 'react';
import api from '../services/api';
import { usePos } from '../context/PosContext';

const EMPTY_SUPPLIER = {
  name: '',
  location: '',
  phone: '',
  email: '',
  notes: '',
};

const PAGE_SIZE = 8;

function SuppliersPage() {
  const { shopVersion } = usePos();
  const [suppliers, setSuppliers] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);

  const [showModal, setShowModal] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState(null);
  const [form, setForm] = useState(EMPTY_SUPPLIER);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [toastMsg, setToastMsg] = useState('');

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 2500);
  };

  const loadSuppliers = useCallback(async () => {
    setLoading(true);
    try {
      const q = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
      const res = await api.get(`suppliers/${q}`);
      setSuppliers(res.data);
    } catch (err) {
      console.error('Failed to load suppliers:', err);
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    loadSuppliers();
  }, [loadSuppliers, shopVersion]);

  useEffect(() => {
    setPage(1);
  }, [search]);

  const totalPages = Math.max(1, Math.ceil(suppliers.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pagedSuppliers = suppliers.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const openAddModal = () => {
    setEditingSupplier(null);
    setForm(EMPTY_SUPPLIER);
    setError('');
    setShowModal(true);
  };

  const openEditModal = (sup) => {
    setEditingSupplier(sup);
    setForm({
      name: sup.name || '',
      location: sup.location || '',
      phone: sup.phone || '',
      email: sup.email || '',
      notes: sup.notes || '',
    });
    setError('');
    setShowModal(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setError('Supplier name is required.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      if (editingSupplier) {
        await api.patch(`suppliers/${editingSupplier.id}/`, form);
        showToast('Supplier updated!');
      } else {
        await api.post('suppliers/', form);
        showToast('Supplier added!');
      }
      setShowModal(false);
      await loadSuppliers();
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to save supplier.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    try {
      await api.delete(`suppliers/${id}/`);
      setConfirmDeleteId(null);
      await loadSuppliers();
      showToast('Supplier removed.');
    } catch (err) {
      console.error('Failed to delete supplier:', err);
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

      {/* Header */}
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
        <div>
          <h3 className="fw-bold mb-0" style={{ color: '#0F172A' }}>
            Suppliers
          </h3>
          <small className="text-muted">Manage wholesale suppliers, addresses &amp; contact details</small>
        </div>

        <div className="d-flex flex-wrap align-items-center gap-2">
          <div className="position-relative" style={{ minWidth: 230 }}>
            <i className="bi bi-search text-muted position-absolute top-50 translate-middle-y" style={{ left: 12 }} />
            <input
              type="search"
              className="form-control form-control-sm bg-white rounded-3 ps-5"
              style={{ borderColor: '#E2E8F0' }}
              placeholder="Search supplier..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <button type="button" className="btn btn-primary btn-sm rounded-3 fw-semibold px-3 py-1.5" onClick={openAddModal}>
            <i className="bi bi-plus-lg me-1" /> Add Supplier
          </button>
        </div>
      </div>

      {/* Supplier Data Table Card matching attached Image 2 */}
      <div className="bizpoa-card p-3 p-md-4">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead>
              <tr style={{ borderBottom: '1px solid #E2E8F0' }}>
                <th className="text-muted fw-semibold small py-3">Supplier Name</th>
                <th className="text-muted fw-semibold small py-3">Address</th>
                <th className="text-muted fw-semibold small py-3 text-end">Contact</th>
                <th className="text-muted fw-semibold small py-3 text-end" style={{ width: 110 }}>
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="4" className="text-center text-muted py-5">
                    Loading suppliers...
                  </td>
                </tr>
              ) : pagedSuppliers.length === 0 ? (
                <tr>
                  <td colSpan="4" className="text-center text-muted py-5">
                    No suppliers found. Click <strong>+ Add Supplier</strong> to add one.
                  </td>
                </tr>
              ) : (
                pagedSuppliers.map((sup) => (
                  <tr key={sup.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                    <td className="py-3 fw-medium text-dark">
                      {sup.name}
                      {sup.purchase_count > 0 && (
                        <span
                          className="ms-2 badge rounded-pill"
                          style={{ backgroundColor: '#CCFBF1', color: '#0F766E', fontSize: '0.68rem' }}
                        >
                          {sup.purchase_count} orders
                        </span>
                      )}
                    </td>
                    <td className="py-3 text-muted small">{sup.location || '—'}</td>
                    <td className="py-3 text-end mono-num small text-dark">
                      {sup.phone || '—'}
                      {sup.phone && (
                        <a
                          href={`tel:${sup.phone}`}
                          className="ms-2 text-muted text-decoration-none"
                          title={`Call ${sup.phone}`}
                        >
                          <i className="bi bi-telephone" />
                        </a>
                      )}
                    </td>
                    <td className="py-3 text-end">
                      {confirmDeleteId === sup.id ? (
                        <div className="d-inline-flex gap-1">
                          <button
                            type="button"
                            className="btn btn-danger btn-sm py-0 px-2"
                            onClick={() => handleDelete(sup.id)}
                          >
                            Yes
                          </button>
                          <button
                            type="button"
                            className="btn btn-light border btn-sm py-0 px-2"
                            onClick={() => setConfirmDeleteId(null)}
                          >
                            No
                          </button>
                        </div>
                      ) : (
                        <div className="d-inline-flex align-items-center gap-2">
                          <button
                            type="button"
                            className="btn btn-link btn-sm p-0 text-primary"
                            title="Edit supplier"
                            onClick={() => openEditModal(sup)}
                          >
                            <i className="bi bi-pencil-square fs-6" />
                          </button>
                          <button
                            type="button"
                            className="btn btn-link btn-sm p-0 text-danger"
                            title="Delete supplier"
                            onClick={() => setConfirmDeleteId(sup.id)}
                          >
                            <i className="bi bi-trash fs-6" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Clean Pagination Footer matching Image 2 */}
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 pt-3 mt-2">
          <div className="d-flex align-items-center gap-1">
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPage(p)}
                className={`btn btn-sm rounded-2 px-2.5 fw-semibold ${
                  p === currentPage ? 'bg-light border text-dark' : 'btn-link text-muted text-decoration-none'
                }`}
              >
                {p}
              </button>
            ))}
          </div>

          <div className="d-flex align-items-center gap-2">
            <button
              type="button"
              className="btn btn-light border btn-sm px-3 fw-semibold"
              disabled={currentPage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </button>
            <button
              type="button"
              className="btn btn-light border btn-sm px-3 fw-semibold"
              disabled={currentPage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Add / Edit Supplier Modal */}
      {showModal && (
        <div className="modal d-block" tabIndex="-1" style={{ backgroundColor: 'rgba(11,34,57,0.5)' }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content rounded-4 border-0 shadow">
              <div className="modal-header border-0 pb-1">
                <h5 className="modal-title fw-bold">
                  {editingSupplier ? `Edit Supplier — ${editingSupplier.name}` : 'Add Supplier'}
                </h5>
                <button type="button" className="btn-close" onClick={() => setShowModal(false)} />
              </div>
              <form onSubmit={handleSave}>
                <div className="modal-body pt-2 d-flex flex-column gap-2.5">
                  {error && <div className="alert alert-danger py-2 small mb-0">{error}</div>}
                  <div>
                    <label className="form-label small fw-semibold mb-1">Supplier Name *</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      placeholder="e.g. Kamukunji Wholesale Distributors"
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      required
                    />
                  </div>
                  <div>
                    <label className="form-label small fw-semibold mb-1">Address / Location</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      placeholder="e.g. Mombasa Road, Nairobi"
                      value={form.location}
                      onChange={(e) => setForm({ ...form, location: e.target.value })}
                    />
                  </div>
                  <div className="row g-2">
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold mb-1">Contact Phone</label>
                      <input
                        type="tel"
                        className="form-control form-control-sm mono-num"
                        placeholder="0722111222"
                        value={form.phone}
                        onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold mb-1">Email (Optional)</label>
                      <input
                        type="email"
                        className="form-control form-control-sm"
                        placeholder="orders@supplier.co.ke"
                        value={form.email}
                        onChange={(e) => setForm({ ...form, email: e.target.value })}
                      />
                    </div>
                  </div>
                  <div>
                    <label className="form-label small fw-semibold mb-1">Notes</label>
                    <textarea
                      rows="2"
                      className="form-control form-control-sm"
                      value={form.notes}
                      onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    />
                  </div>
                </div>
                <div className="modal-footer border-0">
                  <button type="button" className="btn btn-light btn-sm" onClick={() => setShowModal(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary btn-sm px-4 fw-semibold" disabled={saving}>
                    {saving ? 'Saving...' : editingSupplier ? 'Update Supplier' : 'Save Supplier'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default SuppliersPage;
