import { useCallback, useEffect, useState } from 'react';
import api from '../services/api';
import { usePos } from '../context/PosContext';
import BarcodeScannerModal from '../components/BarcodeScannerModal';
import ProductFormModal from '../components/ProductFormModal';

function StockPage() {
  const { settings, formatMoney, refreshStats, shopVersion } = usePos();
  const [subTab, setSubTab] = useState('inventory'); // 'inventory' | 'purchases' | 'suppliers'
  const [products, setProducts] = useState([]);
  const [archivedProducts, setArchivedProducts] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [confirmArchiveId, setConfirmArchiveId] = useState(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [showScanner, setShowScanner] = useState(false);
  const [toastMsg, setToastMsg] = useState('');

  // Supplier form
  const [supForm, setSupForm] = useState({ name: '', phone: '', location: '', notes: '' });
  const [savingSupplier, setSavingSupplier] = useState(false);

  // Purchase form
  const [purForm, setPurForm] = useState({
    supplier_id: '',
    product_id: '',
    quantity: '10',
    unit_cost: '',
    payment_method: 'mpesa',
    reference_no: '',
  });
  const [savingPurchase, setSavingPurchase] = useState(false);

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 2500);
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [activeRes, archivedRes, supRes, purRes] = await Promise.all([
        api.get('products/'),
        api.get('products/archived/'),
        api.get('suppliers/'),
        api.get('purchases/'),
      ]);
      setProducts(activeRes.data);
      setArchivedProducts(archivedRes.data);
      setSuppliers(supRes.data);
      setPurchases(purRes.data);
      await refreshStats();
    } catch (err) {
      console.error('Failed to load stock/purchases/suppliers:', err);
    } finally {
      setLoading(false);
    }
  }, [refreshStats]);

  useEffect(() => {
    loadAll();
  }, [loadAll, shopVersion]);

  const lowStockThreshold = Number(settings.low_stock_threshold || 5);
  const totalUnits = products.reduce((sum, p) => sum + Number(p.stock || 0), 0);
  const totalValue = products.reduce((sum, p) => sum + Number(p.stock || 0) * Number(p.price || 0), 0);
  const lowStockCount = products.filter((p) => Number(p.stock) <= lowStockThreshold).length;

  const filteredProducts = products.filter((p) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      (p.barcode || '').toLowerCase().includes(q) ||
      (p.category_name || '').toLowerCase().includes(q)
    );
  });

  const handleAdjustStock = async (productId, delta) => {
    try {
      await api.post(`products/${productId}/adjust-stock/`, { delta });
      await loadAll();
    } catch (err) {
      console.error('Stock adjustment failed:', err);
    }
  };

  const handleArchiveProduct = async (productId) => {
    try {
      await api.post(`products/${productId}/archive/`, {});
      setConfirmArchiveId(null);
      await loadAll();
      showToast('Item moved to archived');
    } catch (err) {
      console.error('Failed to archive item:', err);
    }
  };

  const handleRestoreProduct = async (productId, stock = 12) => {
    try {
      await api.post(`products/${productId}/restore/`, { stock });
      await loadAll();
      showToast('Item restored to active stock');
    } catch (err) {
      console.error('Failed to restore item:', err);
    }
  };

  const handleScanResult = async (barcode, mode, receiveQty) => {
    try {
      const res = await api.get(`products/by-barcode/?code=${encodeURIComponent(barcode)}`);
      const product = res.data;
      const qty = mode === 'receive' ? receiveQty : 1;
      const adj = await api.post(`products/${product.id}/adjust-stock/`, { delta: qty });
      await loadAll();
      return { ok: true, message: `Restocked ${adj.data.name} (+${qty} -> ${adj.data.stock})` };
    } catch {
      return { ok: false, message: `Barcode "${barcode}" not found — register below` };
    }
  };

  const handleAddSupplier = async (e) => {
    e.preventDefault();
    setSavingSupplier(true);
    try {
      await api.post('suppliers/', supForm);
      setSupForm({ name: '', phone: '', location: '', notes: '' });
      await loadAll();
      showToast('Supplier saved!');
    } catch (err) {
      console.error('Failed to save supplier:', err);
    } finally {
      setSavingSupplier(false);
    }
  };

  const handleRecordPurchase = async (e) => {
    e.preventDefault();
    if (!purForm.product_id) return;
    setSavingPurchase(true);
    try {
      await api.post('purchases/', {
        supplier_id: purForm.supplier_id ? Number(purForm.supplier_id) : null,
        payment_method: purForm.payment_method,
        reference_no: purForm.reference_no,
        items: [
          {
            product_id: Number(purForm.product_id),
            quantity: Number(purForm.quantity || 1),
            unit_cost: purForm.unit_cost ? Number(purForm.unit_cost) : undefined,
          },
        ],
      });
      setPurForm({
        supplier_id: '',
        product_id: '',
        quantity: '10',
        unit_cost: '',
        payment_method: 'mpesa',
        reference_no: '',
      });
      await loadAll();
      showToast('Purchase recorded & stock updated!');
    } catch (err) {
      console.error('Failed to record purchase:', err);
    } finally {
      setSavingPurchase(false);
    }
  };

  return (
    <div className="d-flex flex-column gap-3">
      {toastMsg && (
        <div
          className="position-fixed top-0 start-50 translate-middle-x mt-3 px-3 py-2 rounded-pill text-white fw-semibold shadow"
          style={{ backgroundColor: '#14201B', fontSize: '0.8rem', zIndex: 1080 }}
        >
          {toastMsg}
        </div>
      )}

      {/* Sub-tab Pills: Products | Purchases | Suppliers */}
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
        <div>
          <h3 className="fw-bold mb-0" style={{ color: '#0F172A' }}>
            Products &amp; Inventory
          </h3>
          <small className="text-muted">Add, edit prices, manage stock levels &amp; categories</small>
        </div>
        <div className="d-flex gap-2">
          <button
            type="button"
            className="btn bg-white border rounded-3 btn-sm fw-semibold px-3"
            style={{ borderColor: '#E2E8F0', color: '#0F172A' }}
            onClick={() => setShowScanner(true)}
          >
            <i className="bi bi-upc-scan me-1" /> Scan Barcode
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm rounded-3 fw-semibold px-3"
            onClick={() => {
              setEditingProduct(null);
              setShowAddModal(true);
            }}
          >
            <i className="bi bi-plus-lg me-1" /> Add Product
          </button>
        </div>
      </div>

      <div className="d-flex gap-2 overflow-x-auto border-bottom">
        {[
          { id: 'inventory', label: `Products (${products.length})` },
          { id: 'purchases', label: `Purchases (${purchases.length})` },
          { id: 'suppliers', label: `Suppliers (${suppliers.length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`bizpoa-tab-line ${subTab === tab.id ? 'active' : ''}`}
            onClick={() => setSubTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {subTab === 'inventory' && (
        <>
          <div className="row g-2">
            <div className="col-4">
              <div className="bizpoa-card p-3 h-100">
                <div className="text-muted fw-semibold" style={{ fontSize: '0.72rem' }}>Total Items</div>
                <div className="fs-4 fw-bold mono-num mt-1">{products.length}</div>
              </div>
            </div>
            <div className="col-4">
              <div className="bizpoa-card p-3 h-100">
                <div className="text-muted fw-semibold" style={{ fontSize: '0.72rem' }}>Stock Units</div>
                <div className="fs-4 fw-bold mono-num mt-1">{totalUnits.toLocaleString()}</div>
              </div>
            </div>
            <div className="col-4">
              <div className="bizpoa-card p-3 h-100">
                <div className="text-muted fw-semibold" style={{ fontSize: '0.72rem' }}>Low Stock</div>
                <div
                  className="fs-4 fw-bold mono-num mt-1"
                  style={{ color: lowStockCount > 0 ? '#9A5A0A' : '#14201B' }}
                >
                  {lowStockCount}
                </div>
              </div>
            </div>
          </div>

          <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
            <div>
              <h5 className="fw-bold mb-0">Inventory Catalog</h5>
              <small className="text-muted mono-num">Stock Value: {formatMoney(totalValue)}</small>
            </div>
          </div>

          <div className="position-relative">
            <i className="bi bi-search text-muted position-absolute top-50 translate-middle-y" style={{ left: 13 }} />
            <input
              type="search"
              className="form-control bg-white rounded-3 ps-5"
              style={{ borderColor: '#E2E8F0' }}
              placeholder="Search products by name, category, or barcode..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          {loading ? (
            <div className="bizpoa-card p-4 text-center text-muted">Loading inventory...</div>
          ) : filteredProducts.length === 0 ? (
            <div className="bizpoa-card p-4 text-center text-muted">No inventory items match your search.</div>
          ) : (
            <div className="d-flex flex-column gap-2">
              {filteredProducts.map((p) => {
                const isLow = Number(p.stock) <= lowStockThreshold;
                return (
                  <div key={p.id} className="bizpoa-card p-3">
                    <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
                      <div className="min-width-0 flex-grow-1">
                        <div className="d-flex align-items-center gap-2">
                          <span className="fw-bold small text-truncate">{p.name}</span>
                          {p.category_name && (
                            <span className="badge rounded-pill text-bg-light border" style={{ fontSize: '0.68rem' }}>
                              {p.category_name}
                            </span>
                          )}
                          {isLow && (
                            <span
                              className="badge rounded-pill"
                              style={{ backgroundColor: '#FAEACB', color: '#9A5A0A', fontSize: '0.68rem' }}
                            >
                              Low
                            </span>
                          )}
                        </div>
                        <div className="d-flex align-items-center gap-3 mt-1">
                          <span className="small fw-bold mono-num text-primary">{formatMoney(p.price)}</span>
                          {p.barcode && <small className="text-muted mono-num">BC: {p.barcode}</small>}
                        </div>
                      </div>

                      <div className="d-flex align-items-center gap-2">
                        <div className="d-flex align-items-center gap-1 p-1 rounded-3" style={{ backgroundColor: '#EEF1EE' }}>
                          <button
                            type="button"
                            className="btn btn-sm bg-white border-0 fw-bold px-2 py-0"
                            onClick={() => handleAdjustStock(p.id, -1)}
                          >
                            −
                          </button>
                          <span className="px-2 small fw-bold mono-num">{p.stock}</span>
                          <button
                            type="button"
                            className="btn btn-sm bg-white border-0 fw-bold px-2 py-0"
                            onClick={() => handleAdjustStock(p.id, 1)}
                          >
                            +
                          </button>
                        </div>

                        <button
                          type="button"
                          className="btn btn-sm fw-bold rounded-3 px-2"
                          style={{ backgroundColor: '#CCFBF1', color: '#0F766E', fontSize: '0.75rem' }}
                          onClick={() => handleAdjustStock(p.id, 10)}
                        >
                          +10
                        </button>

                        <button
                          type="button"
                          className="btn btn-sm btn-outline-primary rounded-3 px-2 py-1 fw-semibold"
                          style={{ fontSize: '0.75rem' }}
                          title="Edit product"
                          onClick={() => {
                            setEditingProduct(p);
                            setShowAddModal(true);
                          }}
                        >
                          <i className="bi bi-pencil me-1" /> Edit
                        </button>

                        <button
                          type="button"
                          className="btn btn-sm text-muted p-1"
                          title="Archive item"
                          onClick={() => setConfirmArchiveId(p.id)}
                        >
                          <i className="bi bi-trash" />
                        </button>
                      </div>
                    </div>

                    {confirmArchiveId === p.id && (
                      <div
                        className="mt-2 p-2 rounded-3 d-flex align-items-center justify-content-between small"
                        style={{ backgroundColor: '#F7DCD8', color: '#B0322A' }}
                      >
                        <span className="fw-semibold">Archive this product from active catalog?</span>
                        <div className="d-flex gap-1">
                          <button
                            type="button"
                            className="btn btn-danger btn-sm py-0 px-2 fw-bold"
                            onClick={() => handleArchiveProduct(p.id)}
                          >
                            Archive
                          </button>
                          <button
                            type="button"
                            className="btn btn-light btn-sm py-0 px-2 border"
                            onClick={() => setConfirmArchiveId(null)}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {archivedProducts.length > 0 && (
            <div className="mt-2">
              <div className="small fw-bold text-uppercase text-muted mb-2">
                Archived / Sold Out Items ({archivedProducts.length})
              </div>
              <div className="d-flex flex-column gap-2">
                {archivedProducts.map((item) => (
                  <div
                    key={item.id}
                    className="p-2.5 rounded-3 d-flex align-items-center justify-content-between bg-white"
                    style={{ border: '1px dashed #DAE1DC' }}
                  >
                    <div>
                      <div className="small fw-semibold text-decoration-line-through text-muted">{item.name}</div>
                      <small style={{ color: '#9A5A0A', fontSize: '0.7rem' }}>Inactive</small>
                    </div>
                    <button
                      type="button"
                      className="btn btn-sm bg-white border fw-bold text-primary rounded-3"
                      style={{ fontSize: '0.75rem' }}
                      onClick={() => handleRestoreProduct(item.id, 12)}
                    >
                      <i className="bi bi-arrow-counterclockwise me-1" /> Restock +12
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* Purchases Sub-tab */}
      {subTab === 'purchases' && (
        <div className="row g-3">
          <div className="col-lg-5">
            <div className="bizpoa-card p-3">
              <h6 className="fw-bold mb-3">Record Stock Purchase</h6>
              <form onSubmit={handleRecordPurchase} className="d-flex flex-column gap-2">
                <div>
                  <label className="form-label small fw-semibold mb-1">Supplier</label>
                  <select
                    className="form-select form-select-sm"
                    value={purForm.supplier_id}
                    onChange={(e) => setPurForm({ ...purForm, supplier_id: e.target.value })}
                  >
                    <option value="">Direct / Walk-in Supplier</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="form-label small fw-semibold mb-1">Product</label>
                  <select
                    className="form-select form-select-sm"
                    value={purForm.product_id}
                    onChange={(e) => {
                      const chosen = products.find((p) => String(p.id) === e.target.value);
                      setPurForm({
                        ...purForm,
                        product_id: e.target.value,
                        unit_cost: chosen ? String(chosen.cost_price || 0) : '',
                      });
                    }}
                    required
                  >
                    <option value="">Select product...</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} (Stock: {p.stock})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="row g-2">
                  <div className="col-6">
                    <label className="form-label small fw-semibold mb-1">Qty Purchased</label>
                    <input
                      type="number"
                      min="1"
                      className="form-control form-control-sm"
                      value={purForm.quantity}
                      onChange={(e) => setPurForm({ ...purForm, quantity: e.target.value })}
                      required
                    />
                  </div>
                  <div className="col-6">
                    <label className="form-label small fw-semibold mb-1">Unit Cost (KSH)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      className="form-control form-control-sm"
                      value={purForm.unit_cost}
                      onChange={(e) => setPurForm({ ...purForm, unit_cost: e.target.value })}
                      required
                    />
                  </div>
                </div>
                <div className="row g-2">
                  <div className="col-6">
                    <label className="form-label small fw-semibold mb-1">Paid Via</label>
                    <select
                      className="form-select form-select-sm"
                      value={purForm.payment_method}
                      onChange={(e) => setPurForm({ ...purForm, payment_method: e.target.value })}
                    >
                      <option value="mpesa">M-Pesa</option>
                      <option value="cash">Cash</option>
                    </select>
                  </div>
                  <div className="col-6">
                    <label className="form-label small fw-semibold mb-1">Invoice / Ref #</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      placeholder="e.g. PO-104"
                      value={purForm.reference_no}
                      onChange={(e) => setPurForm({ ...purForm, reference_no: e.target.value })}
                    />
                  </div>
                </div>
                <button type="submit" className="btn btn-primary btn-sm fw-bold mt-2" disabled={savingPurchase}>
                  {savingPurchase ? 'Saving...' : 'Save Purchase & Restock'}
                </button>
              </form>
            </div>
          </div>

          <div className="col-lg-7">
            <div className="bizpoa-card p-3">
              <h6 className="fw-bold mb-3">Purchase History</h6>
              {purchases.length === 0 ? (
                <p className="text-muted small mb-0">No stock purchases recorded yet.</p>
              ) : (
                <div className="d-flex flex-column gap-2">
                  {purchases.map((pur) => (
                    <div key={pur.id} className="p-2.5 rounded-3 border bg-white d-flex justify-content-between align-items-center">
                      <div>
                        <div className="fw-bold small">
                          {pur.supplier_name} {pur.reference_no ? `· ${pur.reference_no}` : ''}
                        </div>
                        <small className="text-muted">
                          {(pur.items || []).map((it) => `${it.quantity}x ${it.product_name}`).join(', ')} ·{' '}
                          <span className="text-uppercase">{pur.payment_method}</span>
                        </small>
                      </div>
                      <div className="fw-bold mono-num text-primary">{formatMoney(pur.total_amount)}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Suppliers Sub-tab */}
      {subTab === 'suppliers' && (
        <div className="row g-3">
          <div className="col-lg-5">
            <div className="bizpoa-card p-3">
              <h6 className="fw-bold mb-3">Add Supplier</h6>
              <form onSubmit={handleAddSupplier} className="d-flex flex-column gap-2">
                <div>
                  <label className="form-label small fw-semibold mb-1">Supplier Name</label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    placeholder="e.g. Kamukunji Distributors"
                    value={supForm.name}
                    onChange={(e) => setSupForm({ ...supForm, name: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <label className="form-label small fw-semibold mb-1">Phone Number</label>
                  <input
                    type="tel"
                    className="form-control form-control-sm mono-num"
                    placeholder="0722111222"
                    value={supForm.phone}
                    onChange={(e) => setSupForm({ ...supForm, phone: e.target.value })}
                  />
                </div>
                <div>
                  <label className="form-label small fw-semibold mb-1">Location</label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    placeholder="e.g. Nairobi CBD"
                    value={supForm.location}
                    onChange={(e) => setSupForm({ ...supForm, location: e.target.value })}
                  />
                </div>
                <button type="submit" className="btn btn-primary btn-sm fw-bold mt-2" disabled={savingSupplier}>
                  {savingSupplier ? 'Saving...' : 'Save Supplier'}
                </button>
              </form>
            </div>
          </div>

          <div className="col-lg-7">
            <div className="bizpoa-card p-3">
              <h6 className="fw-bold mb-3">Registered Suppliers</h6>
              {suppliers.length === 0 ? (
                <p className="text-muted small mb-0">No suppliers added yet.</p>
              ) : (
                <div className="d-flex flex-column gap-2">
                  {suppliers.map((sup) => (
                    <div key={sup.id} className="p-2.5 rounded-3 border bg-white d-flex justify-content-between align-items-center">
                      <div>
                        <div className="fw-bold small">{sup.name}</div>
                        <small className="text-muted">
                          {sup.phone || 'No phone'} {sup.location ? `· ${sup.location}` : ''}
                        </small>
                      </div>
                      <span className="badge text-bg-light border">{sup.purchase_count || 0} orders</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <BarcodeScannerModal
        isOpen={showScanner}
        onClose={() => setShowScanner(false)}
        products={products}
        defaultMode="receive"
        onScanResult={handleScanResult}
        onProductCreated={(created) => {
          loadAll();
          showToast(`Added ${created.name} (${created.stock} units)!`);
        }}
      />

      <ProductFormModal
        isOpen={showAddModal}
        product={editingProduct}
        onClose={() => {
          setShowAddModal(false);
          setEditingProduct(null);
        }}
        onSaved={(wasEditing) => {
          loadAll();
          showToast(wasEditing ? 'Product updated on frontend & backend!' : 'Product added to stock!');
        }}
      />
    </div>
  );
}

export default StockPage;
