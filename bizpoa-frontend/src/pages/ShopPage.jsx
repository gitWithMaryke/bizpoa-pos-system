import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import { usePos } from '../context/PosContext';
import { playBeep } from '../services/audioService';
import { getCategoryHue, getMonogram } from '../utils/productVisuals';
import BarcodeScannerModal from '../components/BarcodeScannerModal';
import ProductFormModal from '../components/ProductFormModal';
import ReceiptModal from '../components/ReceiptModal';

function ProductThumb({ product }) {
  const [imgFailed, setImgFailed] = useState(false);
  const hue = getCategoryHue(product.category_name);
  const src = product.display_image;

  if (!src || imgFailed) {
    return (
      <div
        className="bizpoa-monogram-box w-100"
        style={{
          backgroundColor: `${hue}18`,
          color: hue,
        }}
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

function ShopPage() {
  const navigate = useNavigate();
  const {
    settings,
    cart,
    addToCart,
    updateCartQty,
    removeFromCart,
    clearCart,
    formatMoney,
    activeShift,
    todayIncome,
    todaySalesCount,
    refreshStats,
    shopVersion,
  } = usePos();

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [selectedFilter, setSelectedFilter] = useState('all');
  const [localSearch, setLocalSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [toastMsg, setToastMsg] = useState('');

  const [showAddModal, setShowAddModal] = useState(false);
  const [showBarcodeModal, setShowBarcodeModal] = useState(false);

  // Checkout Modal state (Cash & M-Pesa only)
  const [showCheckoutModal, setShowCheckoutModal] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [cashTendered, setCashTendered] = useState('');
  const [customerName, setCustomerName] = useState('Walk-in Customer');
  const [customerPhone, setCustomerPhone] = useState('');
  const [checkingOut, setCheckingOut] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');

  const [receiptData, setReceiptData] = useState(null);
  const [confirmingMpesa, setConfirmingMpesa] = useState(false);

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 2500);
  };

  const loadShopData = useCallback(async () => {
    setLoading(true);
    try {
      const [prodRes, catRes] = await Promise.all([
        api.get('products/'),
        api.get('categories/'),
      ]);
      setProducts(prodRes.data);
      setCategories(catRes.data);
      await refreshStats();
    } catch (err) {
      console.error('Failed to load shop data:', err);
    } finally {
      setLoading(false);
    }
  }, [refreshStats]);

  useEffect(() => {
    loadShopData();
  }, [loadShopData, shopVersion]);

  const lowStockThreshold = Number(settings.low_stock_threshold || 5);
  const lowStockCount = products.filter((p) => p.stock <= lowStockThreshold).length;

  const cartMap = useMemo(() => {
    const map = new Map();
    cart.forEach((item) => map.set(item.id, item.quantity));
    return map;
  }, [cart]);

  const filteredProducts = useMemo(() => {
    const q = localSearch.trim().toLowerCase();
    return products.filter((product) => {
      const matchesSearch =
        !q ||
        product.name.toLowerCase().includes(q) ||
        (product.description || '').toLowerCase().includes(q) ||
        (product.tags || '').toLowerCase().includes(q) ||
        (product.barcode || '').toLowerCase().includes(q);
      if (!matchesSearch) return false;
      if (selectedFilter === 'low_stock') return product.stock <= lowStockThreshold;
      if (selectedFilter !== 'all') {
        return (product.category_name || '').toLowerCase() === selectedFilter.toLowerCase();
      }
      return true;
    });
  }, [products, localSearch, selectedFilter, lowStockThreshold]);

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = cart.reduce((sum, item) => sum + Number(item.price) * item.quantity, 0);
  const taxRate = Number(settings.tax_rate || 0) / 100;
  const taxAmount = subtotal * taxRate;
  const totalAmount = Math.round((subtotal + taxAmount) * 100) / 100;

  const tenderedNum = Number(cashTendered) || 0;
  const cashChange = tenderedNum > totalAmount ? tenderedNum - totalAmount : 0;
  const cashShort = paymentMethod === 'cash' && tenderedNum > 0 && tenderedNum < totalAmount;

  const quickCashAmounts = useMemo(() => {
    if (totalAmount <= 0) return [];
    return Array.from(
      new Set([
        totalAmount,
        Math.ceil(totalAmount / 100) * 100,
        Math.ceil(totalAmount / 500) * 500,
        Math.ceil(totalAmount / 1000) * 1000,
      ])
    )
      .sort((a, b) => a - b)
      .slice(0, 4);
  }, [totalAmount]);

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
        if (product.stock <= 0) {
          return { ok: false, message: `${product.name} is sold out!` };
        }
        addToCart(product);
        return { ok: true, message: `Added ${product.name} (${formatMoney(product.price)})` };
      }
      const adj = await api.post(`products/${product.id}/adjust-stock/`, { delta: receiveQty });
      await loadShopData();
      return { ok: true, message: `Restocked ${adj.data.name} (+${receiveQty} -> ${adj.data.stock})` };
    } catch {
      return { ok: false, message: `Barcode "${barcode}" not in catalog yet` };
    }
  };

  const handleCheckout = async (e) => {
    e.preventDefault();
    if (cart.length === 0) return;
    if (paymentMethod === 'cash' && tenderedNum > 0 && tenderedNum < totalAmount) {
      setCheckoutError('Cash received is less than the amount due.');
      return;
    }

    setCheckingOut(true);
    setCheckoutError('');
    try {
      const payload = {
        payment_method: paymentMethod,
        customer_name: customerName || 'Walk-in Customer',
        customer_phone: customerPhone,
        cashier_name: activeShift?.cashier_name || 'Cashier',
        items: cart.map((item) => ({ product_id: item.id, quantity: item.quantity })),
      };
      const res = await api.post('sales/checkout/', payload);
      const cashMeta =
        paymentMethod === 'cash'
          ? { tendered: tenderedNum || totalAmount, change: cashChange }
          : null;

      setShowCheckoutModal(false);
      setCashTendered('');
      setReceiptData({ sale: res.data.sale, mpesa: res.data.mpesa, cashMeta });
      clearCart();
      await loadShopData();
      showToast(`Sale #${res.data.sale.id} recorded!`);
    } catch (err) {
      setCheckoutError(err.response?.data?.detail || 'Checkout failed. Please check inputs.');
    } finally {
      setCheckingOut(false);
    }
  };

  const handleConfirmMpesaPaid = async (saleId) => {
    setConfirmingMpesa(true);
    try {
      const res = await api.post(`sales/${saleId}/confirm-payment/`, { status: 'paid' });
      setReceiptData((prev) => (prev ? { ...prev, sale: res.data } : prev));
      await loadShopData();
      showToast('M-Pesa payment confirmed!');
    } catch (err) {
      console.error('Failed to confirm payment:', err);
    } finally {
      setConfirmingMpesa(false);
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

      {/* Today's Sales Emerald Strip */}
      <button
        type="button"
        onClick={() => navigate('/sales')}
        className="bizpoa-income-banner w-100 d-flex align-items-baseline justify-content-between text-start shadow-sm"
      >
        <span className="small fw-semibold opacity-90">Today&apos;s Sales</span>
        <b className="mono-num" style={{ fontSize: '1.08rem' }}>
          {formatMoney(todayIncome)}
        </b>
        <span className="small opacity-80">
          {todaySalesCount} sale{todaySalesCount === 1 ? '' : 's'}
        </span>
      </button>

      <div className="row g-3">
        {/* Left: Product Catalog */}
        <div className="col-lg-8 d-flex flex-column gap-3">
          {/* Search + Barcode Capture + Add Item */}
          <div className="d-flex gap-2 align-items-center">
            <div className="flex-grow-1 position-relative">
              <i
                className="bi bi-search text-muted position-absolute top-50 translate-middle-y"
                style={{ left: 13 }}
              />
              <input
                type="search"
                className="form-control bg-white rounded-3 ps-5"
                style={{ borderColor: '#DAE1DC', height: 42 }}
                placeholder={`Search ${products.length} products...`}
                value={localSearch}
                onChange={(e) => setLocalSearch(e.target.value)}
              />
            </div>

            <button
              type="button"
              className="btn btn-primary d-flex align-items-center justify-content-center rounded-3 shadow-sm"
              style={{ width: 42, height: 42 }}
              title="Capture barcode photo"
              onClick={() => setShowBarcodeModal(true)}
            >
              <i className="bi bi-camera fs-5" />
            </button>

            <button
              type="button"
              className="btn bg-white border rounded-3 d-flex align-items-center gap-1 fw-semibold px-3"
              style={{ height: 42, borderColor: '#DAE1DC', fontSize: '0.82rem' }}
              onClick={() => setShowAddModal(true)}
            >
              <i className="bi bi-plus-lg text-primary" />
              <span className="d-none d-sm-inline">Add</span>
            </button>
          </div>

          {/* Category Filter Chips */}
          <div className="d-flex gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              className={`bizpoa-pill ${selectedFilter === 'all' ? 'active' : ''}`}
              onClick={() => setSelectedFilter('all')}
            >
              All
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                className={`bizpoa-pill ${selectedFilter === cat.name ? 'active' : ''}`}
                onClick={() => setSelectedFilter(cat.name)}
              >
                {cat.name}
              </button>
            ))}
            <button
              type="button"
              className={`bizpoa-pill ${selectedFilter === 'low_stock' ? 'active' : ''}`}
              onClick={() => setSelectedFilter('low_stock')}
            >
              Low stock ({lowStockCount})
            </button>
          </div>

          {/* Product Grid */}
          {loading ? (
            <div className="bizpoa-card p-5 text-center text-muted">Loading products...</div>
          ) : filteredProducts.length === 0 ? (
            <div className="bizpoa-card p-5 text-center text-muted">
              <div className="fw-semibold">No items in this view.</div>
              <small>Click Add or use the Camera icon to capture &amp; register stock.</small>
            </div>
          ) : (
            <div className="row g-2.5">
              {filteredProducts.map((product) => {
                const inCart = cartMap.get(product.id) || 0;
                const isLow = product.stock <= lowStockThreshold;
                const outOfStock = product.stock <= 0;
                const isCartMax = inCart >= product.stock;

                return (
                  <div key={product.id} className="col-6 col-md-4">
                    <button
                      type="button"
                      disabled={outOfStock || isCartMax}
                      onClick={() => handleTapProduct(product)}
                      className={`bizpoa-product-card w-100 h-100 p-2.5 d-flex flex-column justify-content-between text-start position-relative ${
                        outOfStock || isCartMax ? 'out-of-stock' : ''
                      }`}
                    >
                      {inCart > 0 && (
                        <span
                          className="position-absolute top-0 end-0 m-2 badge rounded-pill text-white mono-num shadow-sm"
                          style={{ backgroundColor: '#0F7B5A', minWidth: 24, fontSize: '0.72rem' }}
                        >
                          {inCart}
                        </span>
                      )}

                      <div className="w-100 mb-2">
                        <ProductThumb product={product} />
                      </div>

                      <div className="w-100">
                        <div
                          className="fw-bold text-dark"
                          style={{
                            fontSize: '0.84rem',
                            lineHeight: 1.25,
                            minHeight: '2.1em',
                            display: '-webkit-box',
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden',
                          }}
                        >
                          {product.name}
                        </div>

                        <div className="d-flex align-items-baseline justify-content-between mt-2 pt-2 border-top" style={{ borderColor: '#EEF1EE' }}>
                          <span className="fw-bold mono-num text-dark" style={{ fontSize: '0.84rem' }}>
                            {formatMoney(product.price)}
                          </span>
                          <span
                            className="fw-semibold"
                            style={{
                              fontSize: '0.7rem',
                              color: outOfStock ? '#B0322A' : isLow ? '#9A5A0A' : '#5C6962',
                            }}
                          >
                            {outOfStock ? 'Sold out' : `${product.stock} left`}
                          </span>
                        </div>
                      </div>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Cart Panel */}
        <div className="col-lg-4">
          <div className="bizpoa-card p-3 sticky-top" style={{ top: 76 }}>
            <div className="d-flex justify-content-between align-items-center border-bottom pb-2 mb-3">
              <div className="d-flex align-items-center gap-2">
                <h6 className="fw-bold mb-0">Current Cart</h6>
                {cartCount > 0 && (
                  <span className="badge rounded-pill text-white mono-num" style={{ backgroundColor: '#0F7B5A' }}>
                    {cartCount}
                  </span>
                )}
              </div>
              {cart.length > 0 && (
                <button
                  type="button"
                  className="btn btn-link btn-sm text-danger p-0 text-decoration-none fw-semibold"
                  onClick={clearCart}
                >
                  Clear
                </button>
              )}
            </div>

            {cart.length === 0 ? (
              <div className="text-center py-5 text-muted">
                <i className="bi bi-cart3 fs-2 d-block mb-2 opacity-50" />
                <div className="small fw-medium">Tap a product tile to add to cart</div>
              </div>
            ) : (
              <>
                <div className="d-flex flex-column gap-2 mb-3" style={{ maxHeight: 330, overflowY: 'auto' }}>
                  {cart.map((item) => (
                    <div
                      key={item.id}
                      className="d-flex align-items-center justify-content-between gap-2 p-2 rounded-3"
                      style={{ backgroundColor: '#F6F8F6' }}
                    >
                      <div className="min-width-0 flex-grow-1">
                        <div className="small fw-bold text-truncate">{item.name}</div>
                        <small className="text-muted mono-num">{formatMoney(item.price)} each</small>
                      </div>

                      <div className="d-flex align-items-center gap-1">
                        <button
                          type="button"
                          className="btn btn-sm bg-white border px-2 py-0 fw-bold"
                          onClick={() => updateCartQty(item.id, -1)}
                        >
                          −
                        </button>
                        <span className="px-1 small fw-bold mono-num">{item.quantity}</span>
                        <button
                          type="button"
                          className="btn btn-sm bg-white border px-2 py-0 fw-bold"
                          onClick={() => updateCartQty(item.id, 1)}
                        >
                          +
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm text-danger px-1 py-0 ms-1"
                          onClick={() => removeFromCart(item.id)}
                          title="Remove"
                        >
                          <i className="bi bi-trash" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="border-top pt-3 small">
                  <div className="d-flex justify-content-between text-muted mb-1">
                    <span>Subtotal</span>
                    <span className="mono-num">{formatMoney(subtotal)}</span>
                  </div>
                  {Number(settings.tax_rate || 0) > 0 && (
                    <div className="d-flex justify-content-between text-muted mb-2">
                      <span>Tax ({settings.tax_rate}%)</span>
                      <span className="mono-num">{formatMoney(taxAmount)}</span>
                    </div>
                  )}
                  <div className="d-flex justify-content-between fw-bold fs-6 border-top pt-2 mb-3">
                    <span>Total</span>
                    <span className="mono-num" style={{ color: '#0F7B5A' }}>
                      {formatMoney(totalAmount)}
                    </span>
                  </div>

                  <button
                    type="button"
                    className="btn btn-primary w-100 py-2 fw-bold rounded-3"
                    onClick={() => {
                      setCheckoutError('');
                      setCashTendered('');
                      setShowCheckoutModal(true);
                    }}
                  >
                    Checkout · {formatMoney(totalAmount)} <i className="bi bi-arrow-right ms-1" />
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Checkout Modal (Cash & Safaricom M-Pesa ONLY) */}
      {showCheckoutModal && (
        <div className="modal d-block" tabIndex="-1" style={{ backgroundColor: 'rgba(20,32,27,0.5)' }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content rounded-4 border-0 shadow">
              <div className="modal-header border-0 pb-1">
                <h5 className="modal-title fw-bold">Payment &amp; Checkout</h5>
                <button type="button" className="btn-close" onClick={() => setShowCheckoutModal(false)} />
              </div>

              <form onSubmit={handleCheckout}>
                <div className="modal-body pt-2 d-flex flex-column gap-3">
                  {checkoutError && <div className="alert alert-danger py-2 small mb-0">{checkoutError}</div>}

                  <div
                    className="p-3 rounded-3 d-flex justify-content-between align-items-baseline"
                    style={{ backgroundColor: '#DAEEE5', color: '#0F7B5A' }}
                  >
                    <span className="small fw-bold text-uppercase">Amount Due</span>
                    <span className="fs-4 fw-bold mono-num">{formatMoney(totalAmount)}</span>
                  </div>

                  {/* Method Tabs: Cash & M-Pesa only */}
                  <div
                    className="p-1 rounded-3 d-grid"
                    style={{ gridTemplateColumns: 'repeat(2, 1fr)', gap: 6, backgroundColor: '#EEF1EE' }}
                  >
                    {[
                      { id: 'cash', label: 'Cash', icon: 'bi-cash-coin' },
                      { id: 'mpesa', label: 'M-Pesa', icon: 'bi-phone' },
                    ].map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        className={`btn btn-sm py-2 fw-bold rounded-2 ${
                          paymentMethod === m.id ? 'bg-white shadow-sm text-dark' : 'text-muted border-0'
                        }`}
                        onClick={() => setPaymentMethod(m.id)}
                      >
                        <i className={`bi ${m.icon} me-1`} />
                        {m.label}
                      </button>
                    ))}
                  </div>

                  {paymentMethod === 'cash' && (
                    <div className="d-flex flex-column gap-2">
                      <div>
                        <label className="form-label small fw-semibold text-muted mb-1">
                          Cash Received (KSH)
                        </label>
                        <input
                          type="number"
                          inputMode="decimal"
                          step="0.01"
                          className="form-control mono-num fw-bold"
                          placeholder={String(totalAmount)}
                          value={cashTendered}
                          onChange={(e) => setCashTendered(e.target.value)}
                        />
                      </div>

                      <div className="d-flex flex-wrap gap-1.5">
                        {quickCashAmounts.map((amt) => (
                          <button
                            key={amt}
                            type="button"
                            className="btn btn-light border btn-sm rounded-pill mono-num fw-semibold"
                            style={{ fontSize: '0.76rem' }}
                            onClick={() => setCashTendered(String(amt))}
                          >
                            {amt === totalAmount ? 'Exact' : amt.toLocaleString()}
                          </button>
                        ))}
                      </div>

                      {tenderedNum > 0 && (
                        <div
                          className="p-2.5 rounded-3 d-flex justify-content-between small fw-bold mono-num"
                          style={{
                            backgroundColor: cashShort ? '#F7DCD8' : '#DAEEE5',
                            color: cashShort ? '#B0322A' : '#0F7B5A',
                          }}
                        >
                          <span>{cashShort ? 'Short by' : 'Change due'}</span>
                          <span>{formatMoney(Math.abs(tenderedNum - totalAmount))}</span>
                        </div>
                      )}
                    </div>
                  )}

                  {paymentMethod === 'mpesa' && (
                    <div className="p-3 rounded-3 border" style={{ backgroundColor: '#F3FAF6', borderColor: '#B7E1CD' }}>
                      <div className="d-flex justify-content-between align-items-center mb-2">
                        <span className="small fw-semibold">
                          {settings.mpesa_transaction_type === 'CustomerBuyGoodsOnline'
                            ? 'Safaricom Buy Goods Till'
                            : 'Safaricom Paybill'}
                        </span>
                        <span className="fw-bold mono-num text-primary">
                          {settings.mpesa_till_number || settings.mpesa_paybill || '174379'}
                        </span>
                      </div>
                      <label className="form-label small fw-semibold mb-1">Customer M-Pesa Phone Number</label>
                      <input
                        type="tel"
                        className="form-control mono-num"
                        placeholder="e.g. 0712345678 or 254712345678"
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        required
                      />
                      <small className="text-muted d-block mt-1">
                        Sends a Safaricom Daraja STK Push prompt directly to the customer&apos;s phone.
                      </small>
                    </div>
                  )}

                  <div>
                    <label className="form-label small fw-semibold text-muted mb-1">Customer Name</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                    />
                  </div>
                </div>

                <div className="modal-footer border-0 pt-1">
                  <button type="button" className="btn btn-light btn-sm" onClick={() => setShowCheckoutModal(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary btn-sm px-4 fw-bold" disabled={checkingOut}>
                    {checkingOut
                      ? 'Processing...'
                      : paymentMethod === 'mpesa'
                      ? 'Send Safaricom STK Push'
                      : 'Complete Cash Sale'}
                  </button>
                </div>
              </form>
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
          loadShopData();
          if (modeUsed === 'sell') addToCart(created);
          showToast(`Added ${created.name} to inventory!`);
        }}
      />

      <ProductFormModal
        isOpen={showAddModal}
        onClose={() => setShowAddModal(false)}
        onSaved={() => {
          loadShopData();
          showToast('New item added to inventory!');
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

export default ShopPage;
