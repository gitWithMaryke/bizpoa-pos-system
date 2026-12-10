import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Html5Qrcode } from 'html5-qrcode';
import api from '../services/api';
import { usePos } from '../context/PosContext';

const EMPTY_CUSTOMER = {
  name: '',
  national_id: '',
  phone: '',
  email: '',
  address: '',
  notes: '',
  id_consent_given: true,
};

function CustomersPage() {
  const { formatMoney, shopVersion } = usePos();
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [revealedIds, setRevealedIds] = useState({});

  // Right card tabs: 'scan' | 'manual'
  const [rightTab, setRightTab] = useState('scan');
  const [editingCustomer, setEditingCustomer] = useState(null);
  const [form, setForm] = useState(EMPTY_CUSTOMER);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  // Scan ID state
  const [idFile, setIdFile] = useState(null);
  const [idPreview, setIdPreview] = useState('');
  const [scanningId, setScanningId] = useState(false);
  const [scanBanner, setScanBanner] = useState('');
  const [retainIdImage, setRetainIdImage] = useState(false);
  const fileInputRef = useRef(null);

  // Camera capture for ID
  const [cameraOpen, setCameraOpen] = useState(false);
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  // Customer Profile View Modal
  const [profileData, setProfileData] = useState(null);
  const [loadingProfile, setLoadingProfile] = useState(false);

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 2800);
  };

  const loadCustomers = useCallback(async () => {
    setLoading(true);
    try {
      const q = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
      const res = await api.get(`customers/${q}`);
      setCustomers(res.data);
    } catch (err) {
      console.error('Failed to load customers:', err);
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers, shopVersion]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  }, []);

  useEffect(() => () => stopCamera(), [stopCamera]);

  const processIdImage = async (file) => {
    if (!file) return;
    setIdFile(file);
    setIdPreview(URL.createObjectURL(file));
    setScanningId(true);
    setScanBanner('');
    setFormError('');

    let barcodeId = '';
    if ('BarcodeDetector' in window && 'createImageBitmap' in window) {
      try {
        const bitmap = await window.createImageBitmap(file);
        const detector = new window.BarcodeDetector({
          formats: ['qr_code', 'pdf417', 'code_128', 'code_39'],
        });
        const hits = await detector.detect(bitmap);
        if (hits.length > 0) {
          const match = String(hits[0].rawValue).match(/\b(\d{7,9})\b/);
          if (match) barcodeId = match[1];
        }
      } catch {
        // Fallback below
      }
    }
    if (!barcodeId) {
      try {
        const qr = new Html5Qrcode('bizpoa-id-qr-decoder', { verbose: false });
        const raw = await qr.scanFile(file, false);
        qr.clear();
        const match = String(raw).match(/\b(\d{7,9})\b/);
        if (match) barcodeId = match[1];
      } catch {
        // Not a QR/barcode ID
      }
    }

    try {
      const fd = new FormData();
      fd.append('id_image', file);
      const res = await api.post('customers/scan-id/', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const detectedId = barcodeId || res.data.detected_national_id || '';
      const detectedName = res.data.detected_name || '';

      setForm((prev) => ({
        ...prev,
        name: detectedName || prev.name,
        national_id: detectedId || prev.national_id,
      }));

      setScanBanner(
        detectedId || detectedName
          ? `ID Scanned Successfully! ${detectedName ? `Name: ${detectedName}` : ''} ${
              detectedId ? `| ID: ${detectedId}` : ''
            }`
          : 'ID Image Loaded! Please verify and fill Name, National ID & Phone below.'
      );
    } catch (err) {
      setFormError(err.response?.data?.detail || 'Could not process ID image.');
    } finally {
      setScanningId(false);
    }
  };

  const openCamera = async () => {
    setFormError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      streamRef.current = stream;
      setCameraOpen(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      setFormError('Camera unavailable. Please use Upload Image instead.');
    }
  };

  const captureFromCamera = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `national-id-${Date.now()}.jpg`, { type: 'image/jpeg' });
        stopCamera();
        processIdImage(file);
      },
      'image/jpeg',
      0.92
    );
  };

  const handleSaveCustomer = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setFormError('Customer name is required.');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      const fd = new FormData();
      fd.append('name', form.name.trim());
      fd.append('national_id', form.national_id.trim());
      fd.append('phone', form.phone.trim());
      fd.append('email', form.email.trim());
      fd.append('address', form.address.trim());
      fd.append('notes', form.notes.trim());
      fd.append('id_consent_given', String(Boolean(form.id_consent_given)));
      if (idFile && retainIdImage && form.id_consent_given) {
        fd.append('id_image', idFile);
      }

      if (editingCustomer) {
        await api.patch(`customers/${editingCustomer.id}/`, fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        showToast('Customer updated!');
      } else {
        await api.post('customers/', fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        showToast('Customer saved to frontend & backend!');
      }

      setEditingCustomer(null);
      setForm(EMPTY_CUSTOMER);
      setIdFile(null);
      setIdPreview('');
      setScanBanner('');
      setRetainIdImage(false);
      await loadCustomers();
    } catch (err) {
      setFormError(err.response?.data?.detail || 'Failed to save customer.');
    } finally {
      setSaving(false);
    }
  };

  const handleStartEdit = (customer) => {
    setEditingCustomer(customer);
    setForm({
      name: customer.name || '',
      national_id: customer.national_id || '',
      phone: customer.phone || '',
      email: customer.email || '',
      address: customer.address || '',
      notes: customer.notes || '',
      id_consent_given: Boolean(customer.id_consent_given),
    });
    setRightTab('manual');
    setFormError('');
  };

  const handleViewProfile = async (customerId) => {
    setLoadingProfile(true);
    try {
      const res = await api.get(`customers/${customerId}/loans/`);
      setProfileData(res.data);
    } catch (err) {
      console.error('Failed to load customer profile:', err);
    } finally {
      setLoadingProfile(false);
    }
  };

  const handlePurgeIdImage = async (customerId) => {
    try {
      const res = await api.post(`customers/${customerId}/purge-id-image/`, {});
      setProfileData((prev) => (prev ? { ...prev, customer: res.data } : prev));
      await loadCustomers();
      showToast('Stored National ID photo deleted.');
    } catch (err) {
      console.error('Failed to delete ID photo:', err);
    }
  };

  return (
    <div className="d-flex flex-column gap-3">
      <div id="bizpoa-id-qr-decoder" className="d-none" />

      {toastMsg && (
        <div
          className="position-fixed top-0 start-50 translate-middle-x mt-3 px-3 py-2 rounded-pill text-white fw-semibold shadow"
          style={{ backgroundColor: '#0B2239', fontSize: '0.82rem', zIndex: 1080 }}
        >
          {toastMsg}
        </div>
      )}

      {/* Header Row matching Screenshot 3 */}
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
        <div>
          <h3 className="fw-bold mb-0" style={{ color: '#0F172A' }}>
            Customers
          </h3>
          <small className="text-muted">Manage your customers, National ID verification &amp; credit profiles</small>
        </div>

        <button
          type="button"
          className="btn btn-primary btn-sm rounded-3 fw-semibold px-3 py-2"
          onClick={() => {
            setEditingCustomer(null);
            setForm(EMPTY_CUSTOMER);
            setRightTab('manual');
          }}
        >
          <i className="bi bi-plus-lg me-1" /> Add Customer
        </button>
      </div>

      <div className="row g-3 align-items-start">
        {/* Left: Customer Search & Table */}
        <div className="col-lg-7">
          <div className="bizpoa-card p-3">
            <div className="position-relative mb-3">
              <i className="bi bi-search text-muted position-absolute top-50 translate-middle-y" style={{ left: 13 }} />
              <input
                type="search"
                className="form-control form-control-sm bg-light border-0 rounded-3 ps-5 py-2"
                placeholder="Search customer by name or ID..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div className="table-responsive">
              <table className="table table-hover align-middle small mb-0">
                <thead className="table-light">
                  <tr>
                    <th>Name</th>
                    <th>National ID</th>
                    <th>Phone</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan="4" className="text-center text-muted py-4">
                        Loading customers...
                      </td>
                    </tr>
                  ) : customers.length === 0 ? (
                    <tr>
                      <td colSpan="4" className="text-center text-muted py-4">
                        No customers registered yet.
                      </td>
                    </tr>
                  ) : (
                    customers.map((c) => {
                      const isRevealed = Boolean(revealedIds[c.id]);
                      return (
                        <tr key={c.id}>
                          <td>
                            <div className="fw-semibold text-dark">{c.name}</div>
                            {c.outstanding_balance > 0 && (
                              <small className="text-danger mono-num" style={{ fontSize: '0.72rem' }}>
                                Owes {formatMoney(c.outstanding_balance)}
                              </small>
                            )}
                          </td>
                          <td className="mono-num">
                            <span>{isRevealed ? c.national_id || '-' : c.masked_national_id || '-'}</span>
                            {c.national_id && (
                              <button
                                type="button"
                                className="btn btn-link btn-sm p-0 ms-1 text-muted"
                                title={isRevealed ? 'Mask ID' : 'Reveal ID'}
                                onClick={() =>
                                  setRevealedIds((prev) => ({ ...prev, [c.id]: !prev[c.id] }))
                                }
                              >
                                <i className={`bi ${isRevealed ? 'bi-eye-slash' : 'bi-eye'}`} />
                              </button>
                            )}
                          </td>
                          <td className="mono-num">{c.phone || '-'}</td>
                          <td>
                            <div className="d-flex gap-1">
                              <button
                                type="button"
                                className="btn btn-sm py-0 px-2 fw-semibold rounded-2"
                                style={{ backgroundColor: '#2563EB', color: '#FFFFFF', fontSize: '0.75rem' }}
                                onClick={() => handleViewProfile(c.id)}
                              >
                                View
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm py-0 px-2 fw-semibold rounded-2"
                                style={{ backgroundColor: '#0D9488', color: '#FFFFFF', fontSize: '0.75rem' }}
                                onClick={() => handleStartEdit(c)}
                              >
                                Edit
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Right: Scan ID | Manual Entry Panel */}
        <div className="col-lg-5">
          <div className="bizpoa-card p-3">
            <div className="d-flex border-bottom mb-3">
              <button
                type="button"
                className={`bizpoa-tab-line flex-fill ${rightTab === 'scan' ? 'active' : ''}`}
                onClick={() => setRightTab('scan')}
              >
                Scan ID
              </button>
              <button
                type="button"
                className={`bizpoa-tab-line flex-fill ${rightTab === 'manual' ? 'active' : ''}`}
                onClick={() => setRightTab('manual')}
              >
                {editingCustomer ? 'Edit Customer' : 'Manual Entry'}
              </button>
            </div>

            {formError && <div className="alert alert-danger py-2 small">{formError}</div>}

            {rightTab === 'scan' && (
              <div className="mb-3">
                <div className="bizpoa-id-dropzone">
                  {cameraOpen ? (
                    <div>
                      <video ref={videoRef} playsInline muted className="w-100 rounded-3 mb-2" style={{ maxHeight: 190 }} />
                      <div className="d-flex gap-2 justify-content-center">
                        <button type="button" className="btn btn-primary btn-sm fw-semibold" onClick={captureFromCamera}>
                          <i className="bi bi-camera-fill me-1" /> Capture ID Photo
                        </button>
                        <button type="button" className="btn btn-light btn-sm border" onClick={stopCamera}>
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : idPreview ? (
                    <div>
                      <img src={idPreview} alt="Scanned ID" className="img-fluid rounded-3 mb-2" style={{ maxHeight: 130 }} />
                      <div className="d-flex justify-content-center gap-2">
                        <button
                          type="button"
                          className="btn btn-outline-primary btn-sm"
                          onClick={() => fileInputRef.current?.click()}
                        >
                          Change Photo
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="mb-2" style={{ color: '#38BDF8', fontSize: '2.3rem', lineHeight: 1 }}>
                        <i className="bi bi-person-vcard" />
                      </div>
                      <h6 className="fw-bold mb-1">Scan National ID</h6>
                      <p className="text-muted small mb-3">
                        Place the ID on the scanner or upload a clear photo
                      </p>
                      <div className="d-flex flex-wrap gap-2 justify-content-center">
                        <button
                          type="button"
                          className="btn btn-primary btn-sm px-3 fw-semibold"
                          disabled={scanningId}
                          onClick={() => fileInputRef.current?.click()}
                        >
                          <i className="bi bi-upload me-1" />
                          {scanningId ? 'Processing...' : 'Upload Image'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-outline-primary btn-sm px-3 fw-semibold"
                          onClick={openCamera}
                        >
                          <i className="bi bi-camera me-1" /> Scanner / Camera
                        </button>
                      </div>
                    </>
                  )}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="d-none"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) processIdImage(f);
                    }}
                  />
                </div>

                {scanBanner && (
                  <div
                    className="mt-2 p-2.5 rounded-3 d-flex align-items-center gap-2 small fw-semibold"
                    style={{ backgroundColor: '#DCFCE7', color: '#15803D' }}
                  >
                    <i className="bi bi-check-circle-fill fs-6" />
                    <span>{scanBanner}</span>
                  </div>
                )}
              </div>
            )}

            {/* Shared Customer Verification / Manual Entry Form */}
            <form onSubmit={handleSaveCustomer} className="d-flex flex-column gap-2">
              <div>
                <label className="form-label small fw-semibold mb-1">Full Name *</label>
                <input
                  type="text"
                  className="form-control form-control-sm"
                  placeholder="e.g. Grace Wanjiku"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  required
                />
              </div>
              <div className="row g-2">
                <div className="col-6">
                  <label className="form-label small fw-semibold mb-1">National ID</label>
                  <input
                    type="text"
                    className="form-control form-control-sm mono-num"
                    placeholder="e.g. 34567890"
                    value={form.national_id}
                    onChange={(e) => setForm({ ...form, national_id: e.target.value })}
                  />
                </div>
                <div className="col-6">
                  <label className="form-label small fw-semibold mb-1">Phone Number</label>
                  <input
                    type="tel"
                    className="form-control form-control-sm mono-num"
                    placeholder="0712345678"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  />
                </div>
              </div>

              {rightTab === 'manual' && (
                <div className="row g-2">
                  <div className="col-6">
                    <label className="form-label small fw-semibold mb-1">Email (Optional)</label>
                    <input
                      type="email"
                      className="form-control form-control-sm"
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                    />
                  </div>
                  <div className="col-6">
                    <label className="form-label small fw-semibold mb-1">Location / Address</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={form.address}
                      onChange={(e) => setForm({ ...form, address: e.target.value })}
                    />
                  </div>
                </div>
              )}

              {/* Privacy & Consent Controls */}
              <div className="p-2 rounded-3 bg-light border small">
                <div className="form-check mb-1">
                  <input
                    id="consentCheck"
                    type="checkbox"
                    className="form-check-input"
                    checked={form.id_consent_given}
                    onChange={(e) => setForm({ ...form, id_consent_given: e.target.checked })}
                  />
                  <label htmlFor="consentCheck" className="form-check-label text-muted" style={{ fontSize: '0.74rem' }}>
                    Customer consented to National ID verification (masked by default).
                  </label>
                </div>
                {idFile && (
                  <div className="form-check">
                    <input
                      id="retainImageCheck"
                      type="checkbox"
                      className="form-check-input"
                      checked={retainIdImage}
                      onChange={(e) => setRetainIdImage(e.target.checked)}
                    />
                    <label htmlFor="retainImageCheck" className="form-check-label text-muted" style={{ fontSize: '0.74rem' }}>
                      Retain ID photo on file (leave unchecked to discard photo after verification).
                    </label>
                  </div>
                )}
              </div>

              <div className="d-flex gap-2 mt-1">
                {editingCustomer && (
                  <button
                    type="button"
                    className="btn btn-light border btn-sm"
                    onClick={() => {
                      setEditingCustomer(null);
                      setForm(EMPTY_CUSTOMER);
                    }}
                  >
                    Cancel
                  </button>
                )}
                <button type="submit" className="btn btn-primary btn-sm flex-fill fw-semibold py-2" disabled={saving}>
                  {saving ? 'Saving...' : editingCustomer ? 'Update Customer' : 'Save Customer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>

      {/* Customer Profile & Loan History Modal */}
      {(profileData || loadingProfile) && (
        <div className="modal d-block" tabIndex="-1" style={{ backgroundColor: 'rgba(11,34,57,0.5)' }}>
          <div className="modal-dialog modal-dialog-centered modal-lg">
            <div className="modal-content rounded-4 border-0 shadow">
              <div className="modal-header border-0 pb-1">
                <h5 className="modal-title fw-bold">
                  {profileData?.customer?.name || 'Customer Profile'}
                </h5>
                <button type="button" className="btn-close" onClick={() => setProfileData(null)} />
              </div>
              <div className="modal-body pt-2">
                {loadingProfile || !profileData ? (
                  <div className="p-4 text-center text-muted">Loading customer profile...</div>
                ) : (
                  <>
                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3 pb-3 border-bottom">
                      <div>
                        <div className="small text-muted">
                          {profileData.customer.phone || 'No phone'} · National ID:{' '}
                          <span className="mono-num fw-semibold">
                            {profileData.customer.masked_national_id || 'N/A'}
                          </span>
                        </div>
                        <small className="text-muted">
                          Registered {new Date(profileData.customer.created_at).toLocaleDateString()}
                        </small>
                      </div>
                      <div className="d-flex gap-3">
                        <div className="px-3 py-2 rounded-3 bg-light">
                          <div className="text-muted" style={{ fontSize: '0.7rem' }}>Total Borrowed</div>
                          <div className="fw-bold mono-num">{formatMoney(profileData.customer.total_borrowed)}</div>
                        </div>
                        <div className="px-3 py-2 rounded-3" style={{ backgroundColor: '#FEE2E2' }}>
                          <div className="text-danger" style={{ fontSize: '0.7rem' }}>Outstanding Balance</div>
                          <div className="fw-bold mono-num text-danger">
                            {formatMoney(profileData.customer.outstanding_balance)}
                          </div>
                        </div>
                      </div>
                    </div>

                    {profileData.customer.id_image_url && (
                      <div className="mb-3 p-2.5 rounded-3 border bg-light d-flex justify-content-between align-items-center">
                        <div className="d-flex align-items-center gap-2">
                          <img
                            src={profileData.customer.id_image_url}
                            alt="ID on file"
                            className="rounded-2"
                            style={{ height: 46, width: 70, objectFit: 'cover' }}
                          />
                          <span className="small text-muted">Stored National ID photo (retention policy)</span>
                        </div>
                        <button
                          type="button"
                          className="btn btn-outline-danger btn-sm"
                          onClick={() => handlePurgeIdImage(profileData.customer.id)}
                        >
                          <i className="bi bi-trash me-1" /> Delete ID Photo
                        </button>
                      </div>
                    )}

                    <h6 className="fw-bold mb-2">Loan History</h6>
                    <div className="table-responsive">
                      <table className="table table-sm align-middle small mb-0">
                        <thead className="table-light">
                          <tr>
                            <th>Date</th>
                            <th>Amount</th>
                            <th>Outstanding</th>
                            <th>Status</th>
                            <th>Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {profileData.loans.length === 0 ? (
                            <tr>
                              <td colSpan="5" className="text-center text-muted py-3">
                                No loans recorded for this customer.
                              </td>
                            </tr>
                          ) : (
                            profileData.loans.map((loan) => (
                              <tr key={loan.id}>
                                <td className="mono-num">{loan.date_lent}</td>
                                <td className="mono-num fw-semibold">{formatMoney(loan.amount)}</td>
                                <td className="mono-num text-danger">{formatMoney(loan.outstanding_amount)}</td>
                                <td>
                                  <span
                                    className="badge rounded-pill"
                                    style={{
                                      backgroundColor:
                                        loan.status === 'paid'
                                          ? '#DCFCE7'
                                          : loan.status === 'partial'
                                          ? '#DBEAFE'
                                          : '#FEF3C7',
                                      color:
                                        loan.status === 'paid'
                                          ? '#15803D'
                                          : loan.status === 'partial'
                                          ? '#2563EB'
                                          : '#D97706',
                                    }}
                                  >
                                    {loan.status === 'partial' ? 'Partially paid' : loan.status}
                                  </span>
                                </td>
                                <td>
                                  {loan.status !== 'paid' && (
                                    <Link
                                      to={`/repayments?loanId=${loan.id}`}
                                      className="btn btn-sm btn-primary py-0 px-2"
                                      onClick={() => setProfileData(null)}
                                    >
                                      Record Repayment
                                    </Link>
                                  )}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default CustomersPage;
