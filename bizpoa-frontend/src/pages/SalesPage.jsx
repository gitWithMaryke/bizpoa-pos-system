import { useCallback, useEffect, useMemo, useState } from 'react';
import api from '../services/api';
import { usePos } from '../context/PosContext';
import { playBeep } from '../services/audioService';
import { getCategoryHue, getMonogram } from '../utils/productVisuals';
import BarcodeScannerModal from '../components/BarcodeScannerModal';
import ReceiptModal from '../components/ReceiptModal';

function formatSaleDate(isoStr) {
  if (!isoStr) return '—';
  const date = new Date(isoStr);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function ProductThumb({ product }) {
  const [imgFailed, setImgFailed] = useState(false);
  const hue = getCategoryHue(product.category_name || product.name);
  const src = product.display_image;

  if (!src || imgFailed) {
    return (
      <div
        className="bizpoa-monogram-box w-100"
        style={{ backgroundColor: `${hue}18`, color: hue }}
      >
        {getMonogram(product.name)}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={product.name}
      className="bizpoa-product-img"
      onError={() => setImgFailed(true)}
    />
  );
}

function SalesPage() {
  const {
    settings,
    cart,
    addToCart,
    updateCartQty,
    removeFromCart,
    clearCart,
    formatMoney,
    activeShift,
    refreshStats,
    shopVersion,
  } = usePos();

  const [subTab, setSubTab] = useState('pos'); // 'pos' | 'history' | 'expenses'
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [sales, setSales] = useState([]);
  const [expenses, setExpenses] = useState([]);

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [loading, setLoading] = useState(true);
  const [toastMsg, setToastMsg] = useState('');
  const [showBarcodeModal, setShowBarcodeModal] = useState(false);

  // Current Sale Checkout Panel state
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [cashTendered, setCashTendered] = useState('');
  const [checkingOut, setCheckingOut] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [receiptData, setReceiptData] = useState(null);
  const [confirmingMpesa, setConfirmingMpesa] = useState(false);

  // History filters (NO Export CSV)
  const [historySearch, setHistorySearch] = useState('');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  // Expense form
  const [expForm, setExpForm] = useState({
    title: '',
    category: 'Utilities',
    amount: '',
    payment_method: 'cash',
    notes: '',
  });
  const [savingExp, setSavingExp] = useState(false);

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 2600);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (paymentFilter !== 'all') params.set('payment_method', paymentFilter);
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (historySearch.trim()) params.set('search', historySearch.trim());

      const [prodRes, catRes, custRes, salesRes, expRes] = await Promise.all([
        api.get('products/'),
        api.get('categories/'),
        api.get('customers/'),
        api.get(`sales/?${params.toString()}`),
        api.get('expenses/'),
      ]);
      setProducts(prodRes.data);
      setCategories(catRes.data);
      setCustomers(custRes.data);
      setSales(salesRes.data);
      setExpenses(expRes.data);
      await refreshStats();
    } catch (err) {
      console.error('Failed to load sales data:', err);
    } finally {
      setLoading(false);
    }
  }, [paymentFilter, statusFilter, historySearch, refreshStats]);

  useEffect(() => {
    loadData();
  }, [loadData, shopVersion]);

  const cartMap = useMemo(() => {
    const map = new Map();
    cart.forEach((item) => map.set(item.id, item.quantity));
    return map;
  }, [cart]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const matchesSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q) ||
        (p.category_name || '').toLowerCase().includes(q);
      if (!matchesSearch) return false;
      if (selectedCategory !== 'all') {
        return (p.category_name || '').toLowerCase() === selectedCategory.toLowerCase();
      }
      return true;
    });
  }, [products, search, selectedCategory]);

  const subtotal = cart.reduce((sum, item) => sum + Number(item.price) * item.quantity, 0);
  const taxRatePct = Number(settings.tax_rate || 0);
  const taxAmount = subtotal * (taxRatePct / 100);
  const totalAmount = Math.round((subtotal + taxAmount) * 100) / 100;
  const tenderedNum = Number(cashTendered) || 0;
  const cashChange = tenderedNum > totalAmount ? tenderedNum - totalAmount : 0;

  const handleTapProduct = (product) => {
    const inCart = cartMap.get(product.id) || 0;
    if (product.stock <= 0 || inCart >= product.stock) return;
    playBeep(true);
    addToCart(product);
  };

  const handleScanResult = async (barcode, mode, receiveQty) => {
    try {
      const res = await api.get(`products/by-barcode/?code=${encodeURIComponent(barcode)}`);
      const product = res.data;
      if (mode === 'sell') {
        if (product.stock <= 0) return { ok: false, message: `${product.name} is out of stock!` };
        addToCart(product);
        return { ok: true, message: `Added ${product.name} (${formatMoney(product.price)})` };
      }
      const adj = await api.post(`products/${product.id}/adjust-stock/`, { delta: receiveQty });
      await loadData();
      return { ok: true, message: `Restocked ${adj.data.name} (+${receiveQty} -> ${adj.data.stock})` };
    } catch {
      return { ok: false, message: `Barcode "${barcode}" not in catalog yet` };
    }
  };

  const handleCompleteSale = async () => {
    if (cart.length === 0) return;
    setCheckoutError('');
    if (paymentMethod === 'cash' && tenderedNum > 0 && tenderedNum < totalAmount) {
      setCheckoutError('Cash received is less than total amount.');
      return;
    }
    if (paymentMethod === 'mpesa' && !customerPhone.trim()) {
      setCheckoutError('Please enter customer M-Pesa phone number for STK Push.');
      return;
    }

    setCheckingOut(true);
    try {
      const selectedCust = customers.find((c) => String(c.id) === String(selectedCustomerId));
      const payload = {
        payment_method: paymentMethod,
        customer_id: selectedCust ? selectedCust.id : null,
        customer_name: selectedCust ? selectedCust.name : 'Walk-in Customer',
        customer_phone: customerPhone.trim() || selectedCust?.phone || '',
        cashier_name: activeShift?.cashier_name || 'Cashier',
        items: cart.map((item) => ({ product_id: item.id, quantity: item.quantity })),
      };
      const res = await api.post('sales/checkout/', payload);
      const cashMeta =
        paymentMethod === 'cash'
          ? { tendered: tenderedNum || totalAmount, change: cashChange }
          : null;

      setCashTendered('');
      setReceiptData({ sale: res.data.sale, mpesa: res.data.mpesa, cashMeta });
      clearCart();
      await loadData();
      showToast(`Sale #${res.data.sale.id} completed!`);
    } catch (err) {
      setCheckoutError(err.response?.data?.detail || 'Checkout failed.');
    } finally {
      setCheckingOut(false);
    }
  };

  const handleConfirmMpesaPaid = async (saleId) => {
    setConfirmingMpesa(true);
    try {
      const res = await api.post(`sales/${saleId}/confirm-payment/`, { status: 'paid' });
      setReceiptData((prev) => (prev ? { ...prev, sale: res.data } : prev));
      await loadData();
      showToast('M-Pesa payment confirmed!');
    } catch (err) {
      console.error('Failed to confirm payment:', err);
    } finally {
      setConfirmingMpesa(false);
    }
  };

  const handleRecordExpense = async (e) => {
    e.preventDefault();
    setSavingExp(true);
    try {
      await api.post('expenses/', expForm);
      setExpForm({ title: '', category: 'Utilities', amount: '', payment_method: 'cash', notes: '' });
      await loadData();
      showToast('Expense saved!');
    } catch (err) {
      console.error('Failed to record expense:', err);
    } finally {
      setSavingExp(false);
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

      {/* Header Row matching Screenshot 2 — NO Export CSV */}
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
        <div>
          <h3 className="fw-bold mb-0" style={{ color: '#0F172A' }}>
            Sales
          </h3>
          <small className="text-muted">Process a new sale or review receipts</small>
        </div>

        <div className="d-flex flex-wrap align-items-center gap-2">
          <button
            type="button"
            className="btn bg-white border btn-sm rounded-3 fw-semibold px-3"
            style={{ borderColor: '#E2E8F0', color: '#0F172A' }}
            onClick={() => setShowBarcodeModal(true)}
          >
            <i className="bi bi-upc-scan me-1" /> Scan Barcode
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm rounded-3 fw-semibold px-3"
            onClick={() => {
              setSubTab('pos');
              clearCart();
              setCheckoutError('');
            }}
          >
            <i className="bi bi-cart-plus me-1" /> New Sale
          </button>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="d-flex gap-2 border-bottom">
        <button
          type="button"
          className={`bizpoa-tab-line ${subTab === 'pos' ? 'active' : ''}`}
          onClick={() => setSubTab('pos')}
        >
          POS Till
        </button>
        <button
          type="button"
          className={`bizpoa-tab-line ${subTab === 'history' ? 'active' : ''}`}
          onClick={() => setSubTab('history')}
        >
          Sales History ({sales.length})
        </button>
        <button
          type="button"
          className={`bizpoa-tab-line ${subTab === 'expenses' ? 'active' : ''}`}
          onClick={() => setSubTab('expenses')}
        >
          Expenses ({expenses.length})
        </button>
      </div>

      {subTab === 'pos' && (
        <div className="row g-3 align-items-start">
          {/* Left: Search + Product Grid */}
          <div className="col-lg-8">
            <div className="bizpoa-card p-3">
              <div className="position-relative mb-3">
                <i className="bi bi-search text-muted position-absolute top-50 translate-middle-y" style={{ left: 13 }} />
                <input
                  type="search"
                  className="form-control bg-light border-0 rounded-3 ps-5"
                  placeholder="Search products..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>

              <div className="d-flex gap-2 overflow-x-auto pb-2 mb-2">
                <button
                  type="button"
                  className={`bizpoa-pill ${selectedCategory === 'all' ? 'active' : ''}`}
                  onClick={() => setSelectedCategory('all')}
                >
                  All
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    className={`bizpoa-pill ${selectedCategory === cat.name ? 'active' : ''}`}
                    onClick={() => setSelectedCategory(cat.name)}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>

              {loading && products.length === 0 ? (
                <div className="p-5 text-center text-muted">Loading products...</div>
              ) : filteredProducts.length === 0 ? (
                <div className="p-5 text-center text-muted">No products match your search.</div>
              ) : (
                <div className="row g-2.5">
                  {filteredProducts.map((product) => {
                    const inCart = cartMap.get(product.id) || 0;
                    const outOfStock = product.stock <= 0;
                    return (
                      <div key={product.id} className="col-6 col-sm-4 col-md-3">
                        <button
                          type="button"
                          disabled={outOfStock}
                          onClick={() => handleTapProduct(product)}
                          className={`bizpoa-product-card p-2.5 w-100 text-center d-flex flex-column justify-content-between position-relative ${
                            outOfStock ? 'out-of-stock' : ''
                          }`}
                        >
                          {inCart > 0 && (
                            <span
                              className="position-absolute top-0 end-0 m-2 badge rounded-pill"
                              style={{ backgroundColor: '#0D9488', color: '#FFFFFF', fontSize: '0.7rem' }}
                            >
                              {inCart}
                            </span>
                          )}
                          <ProductThumb product={product} />
                          <div className="mt-2">
                            <div className="fw-semibold small text-truncate text-dark">{product.name}</div>
                            <div className="fw-bold mono-num small" style={{ color: '#0B2239' }}>
                              {formatMoney(product.price)}
                            </div>
                            <div className="text-muted" style={{ fontSize: '0.68rem' }}>
                              {outOfStock ? 'Out of stock' : `${product.stock} left`}
                            </div>
                          </div>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right: Current Sale Cart + Checkout Panel */}
          <div className="col-lg-4">
            <div className="bizpoa-card p-3">
              <div className="d-flex justify-content-between align-items-center pb-2 border-bottom mb-3">
                <h6 className="fw-bold mb-0">Current Sale</h6>
                {cart.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-link btn-sm text-danger text-decoration-none p-0 fw-semibold"
                    onClick={clearCart}
                  >
                    <i className="bi bi-trash me-1" /> Clear All
                  </button>
                )}
              </div>

              {cart.length === 0 ? (
                <div className="py-4 text-center text-muted small">
                  Tap a product on the left to add items to the current sale.
                </div>
              ) : (
                <div className="d-flex flex-column gap-2 mb-3" style={{ maxHeight: 230, overflowY: 'auto' }}>
                  {cart.map((item) => (
                    <div key={item.id} className="d-flex justify-content-between align-items-center py-1 border-bottom">
                      <div className="min-width-0 me-2">
                        <div className="fw-semibold small text-truncate">{item.name}</div>
                        <small className="text-muted mono-num">{formatMoney(item.price)}</small>
                      </div>
                      <div className="d-flex align-items-center gap-1">
                        <button
                          type="button"
                          className="btn btn-light border btn-sm py-0 px-2 fw-bold"
                          onClick={() => updateCartQty(item.id, -1)}
                        >
                          −
                        </button>
                        <span className="px-1 small fw-bold mono-num">×{item.quantity}</span>
                        <button
                          type="button"
                          className="btn btn-light border btn-sm py-0 px-2 fw-bold"
                          onClick={() => updateCartQty(item.id, 1)}
                        >
                          +
                        </button>
                        <button
                          type="button"
                          className="btn btn-link text-danger btn-sm p-0 ms-1"
                          onClick={() => removeFromCart(item.id)}
                          title="Remove"
                        >
                          <i className="bi bi-x-lg" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Optional Customer Link */}
              <div className="mb-2">
                <label className="form-label small fw-semibold text-muted mb-1">Customer (Optional)</label>
                <select
                  className="form-select form-select-sm"
                  value={selectedCustomerId}
                  onChange={(e) => {
                    setSelectedCustomerId(e.target.value);
                    const c = customers.find((x) => String(x.id) === e.target.value);
                    if (c?.phone && !customerPhone) setCustomerPhone(c.phone);
                  }}
                >
                  <option value="">Walk-in Customer</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.phone || c.masked_national_id})
                    </option>
                  ))}
                </select>
              </div>

              {/* Payment Method: Cash or Safaricom M-Pesa STK Push */}
              <div
                className="p-1 rounded-3 d-grid mb-2"
                style={{ gridTemplateColumns: 'repeat(2, 1fr)', gap: 6, backgroundColor: '#F1F5F9' }}
              >
                {[
                  { id: 'cash', label: 'Cash', icon: 'bi-cash-coin' },
                  { id: 'mpesa', label: 'M-Pesa STK', icon: 'bi-phone' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className={`btn btn-sm py-1.5 fw-bold rounded-2 ${
                      paymentMethod === m.id ? 'bg-white shadow-sm text-dark' : 'text-muted border-0'
                    }`}
                    onClick={() => setPaymentMethod(m.id)}
                  >
                    <i className={`bi ${m.icon} me-1`} />
                    {m.label}
                  </button>
                ))}
              </div>

              {paymentMethod === 'cash' ? (
                <div className="mb-2">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className="form-control form-control-sm mono-num"
                    placeholder={`Cash tendered (KES ${totalAmount})`}
                    value={cashTendered}
                    onChange={(e) => setCashTendered(e.target.value)}
                  />
                  {tenderedNum >= totalAmount && totalAmount > 0 && (
                    <div className="small fw-semibold text-primary mt-1 mono-num">
                      Change: {formatMoney(cashChange)}
                    </div>
                  )}
                </div>
              ) : (
                <div className="mb-2">
                  <input
                    type="tel"
                    className="form-control form-control-sm mono-num"
                    placeholder="M-Pesa Phone e.g. 0712345678"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                  />
                </div>
              )}

              {checkoutError && <div className="alert alert-danger py-1.5 small mb-2">{checkoutError}</div>}

              {/* Totals */}
              <div className="border-top pt-2 small">
                <div className="d-flex justify-content-between text-muted mb-1">
                  <span>Subtotal</span>
                  <span className="mono-num fw-semibold text-dark">{formatMoney(subtotal)}</span>
                </div>
                <div className="d-flex justify-content-between text-muted mb-2">
                  <span>Tax ({taxRatePct}%)</span>
                  <span className="mono-num fw-semibold text-dark">{formatMoney(taxAmount)}</span>
                </div>
                <div className="d-flex justify-content-between fw-bold fs-5 border-top pt-2 mb-3">
                  <span>Total</span>
                  <span className="mono-num">{formatMoney(totalAmount)}</span>
                </div>

                <button
                  type="button"
                  disabled={cart.length === 0 || checkingOut}
                  onClick={handleCompleteSale}
                  className="btn btn-primary w-100 py-2.5 fw-bold rounded-3"
                >
                  <i className="bi bi-check-circle-fill me-2" />
                  {checkingOut
                    ? 'Processing...'
                    : paymentMethod === 'mpesa'
                    ? 'Complete Sale (M-Pesa STK)'
                    : 'Complete Sale'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {subTab === 'history' && (
        <div className="d-flex flex-column gap-3">
          <div className="bizpoa-card p-3">
            <div className="row g-2 align-items-end">
              <div className="col-md-5">
                <label className="form-label small text-muted mb-1">Search</label>
                <input
                  type="search"
                  className="form-control form-control-sm"
                  placeholder="Receipt, customer, phone..."
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                />
              </div>
              <div className="col-6 col-md-3">
                <label className="form-label small text-muted mb-1">Payment Method</label>
                <select
                  className="form-select form-select-sm"
                  value={paymentFilter}
                  onChange={(e) => setPaymentFilter(e.target.value)}
                >
                  <option value="all">Cash &amp; M-Pesa</option>
                  <option value="cash">Cash</option>
                  <option value="mpesa">M-Pesa</option>
                </select>
              </div>
              <div className="col-6 col-md-3">
                <label className="form-label small text-muted mb-1">Status</label>
                <select
                  className="form-select form-select-sm"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <option value="all">All statuses</option>
                  <option value="paid">Paid</option>
                  <option value="pending">Pending</option>
                  <option value="failed">Failed</option>
                </select>
              </div>
            </div>
          </div>

          <div className="bizpoa-card p-3">
            <div className="table-responsive">
              <table className="table table-hover align-middle small mb-0">
                <thead className="table-light">
                  <tr>
                    <th>Receipt</th>
                    <th>Customer</th>
                    <th>Method</th>
                    <th>Total</th>
                    <th>Status</th>
                    <th>Date</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {sales.length === 0 ? (
                    <tr>
                      <td colSpan="7" className="text-center text-muted py-4">
                        No sales recorded yet.
                      </td>
                    </tr>
                  ) : (
                    sales.map((sale) => (
                      <tr key={sale.id}>
                        <td className="fw-bold mono-num">#{String(sale.id).padStart(4, '0')}</td>
                        <td>{sale.customer_name || 'Walk-in'}</td>
                        <td className="text-uppercase">{sale.payment_method}</td>
                        <td className="fw-bold mono-num">{formatMoney(sale.total_amount)}</td>
                        <td>
                          <span
                            className="badge rounded-pill"
                            style={{
                              backgroundColor:
                                sale.status === 'paid' ? '#DCFCE7' : sale.status === 'pending' ? '#FEF3C7' : '#FEE2E2',
                              color:
                                sale.status === 'paid' ? '#15803D' : sale.status === 'pending' ? '#D97706' : '#DC2626',
                            }}
                          >
                            {sale.status}
                          </span>
                        </td>
                        <td className="text-muted">{formatSaleDate(sale.created_at)}</td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-primary rounded-2 py-0 px-2"
                            onClick={() => setReceiptData({ sale })}
                          >
                            View Receipt
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {subTab === 'expenses' && (
        <div className="row g-3">
          <div className="col-lg-5">
            <div className="bizpoa-card p-3">
              <h6 className="fw-bold mb-3">Record Shop Expense</h6>
              <form onSubmit={handleRecordExpense} className="d-flex flex-column gap-2">
                <div>
                  <label className="form-label small fw-semibold mb-1">Description</label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    placeholder="e.g. Shop Rent, KPLC Tokens"
                    value={expForm.title}
                    onChange={(e) => setExpForm({ ...expForm, title: e.target.value })}
                    required
                  />
                </div>
                <div className="row g-2">
                  <div className="col-6">
                    <label className="form-label small fw-semibold mb-1">Category</label>
                    <select
                      className="form-select form-select-sm"
                      value={expForm.category}
                      onChange={(e) => setExpForm({ ...expForm, category: e.target.value })}
                    >
                      <option value="Rent">Rent</option>
                      <option value="Utilities">Utilities &amp; Power</option>
                      <option value="Transport">Transport</option>
                      <option value="Salaries">Wages</option>
                      <option value="Supplies">Supplies</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                  <div className="col-6">
                    <label className="form-label small fw-semibold mb-1">Method</label>
                    <select
                      className="form-select form-select-sm"
                      value={expForm.payment_method}
                      onChange={(e) => setExpForm({ ...expForm, payment_method: e.target.value })}
                    >
                      <option value="cash">Cash</option>
                      <option value="mpesa">M-Pesa</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="form-label small fw-semibold mb-1">Amount (KES)</label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    className="form-control form-control-sm mono-num"
                    value={expForm.amount}
                    onChange={(e) => setExpForm({ ...expForm, amount: e.target.value })}
                    required
                  />
                </div>
                <button type="submit" className="btn btn-primary btn-sm fw-bold mt-2" disabled={savingExp}>
                  {savingExp ? 'Saving...' : 'Save Expense'}
                </button>
              </form>
            </div>
          </div>

          <div className="col-lg-7">
            <div className="bizpoa-card p-3">
              <h6 className="fw-bold mb-3">Recorded Expenses</h6>
              {expenses.length === 0 ? (
                <p className="text-muted small mb-0">No expenses recorded yet.</p>
              ) : (
                <div className="d-flex flex-column gap-2">
                  {expenses.map((exp) => (
                    <div key={exp.id} className="p-2.5 rounded-3 border d-flex justify-content-between align-items-center">
                      <div>
                        <div className="fw-bold small">{exp.title}</div>
                        <small className="text-muted">
                          {exp.category} · <span className="text-uppercase">{exp.payment_method}</span> · {exp.expense_date}
                        </small>
                      </div>
                      <span className="fw-bold mono-num text-danger">− {formatMoney(exp.amount)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <BarcodeScannerModal
        isOpen={showBarcodeModal}
        onClose={() => setShowBarcodeModal(false)}
        products={products}
        defaultMode="sell"
        onScanResult={handleScanResult}
        onProductCreated={(created, modeUsed) => {
          loadData();
          if (modeUsed === 'sell') addToCart(created);
          showToast(`Added ${created.name} to inventory!`);
        }}
      />

      <ReceiptModal
        isOpen={Boolean(receiptData)}
        onClose={() => setReceiptData(null)}
        sale={receiptData?.sale}
        mpesaInfo={receiptData?.mpesa}
        cashMeta={receiptData?.cashMeta}
        onConfirmMpesaPaid={handleConfirmMpesaPaid}
        confirmingMpesa={confirmingMpesa}
      />
    </div>
  );
}

export default SalesPage;
