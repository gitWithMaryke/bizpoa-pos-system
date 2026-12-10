import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import { usePos } from '../context/PosContext';

const UOM_OPTIONS = ['Piece', 'Pack', 'Kg', 'Litre', 'Carton', 'Box'];
const TAX_OPTIONS = [
  { label: '0% (No Tax)', value: '0' },
  { label: '16% VAT', value: '16' },
  { label: '8% Reduced', value: '8' },
];
const WAREHOUSE_OPTIONS = ['Main Warehouse', 'Shop Floor Store', 'Nairobi Depot', 'Thika Branch'];

const makeEmptyRow = () => ({
  key: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  product_id: '',
  unit_of_measure: 'Piece',
  tax_rate: '0',
  quantity: '1',
  unit_cost: '0',
});

function ReceivingPage() {
  const navigate = useNavigate();
  const { formatMoney, refreshStats, shopVersion } = usePos();

  const [tab, setTab] = useState('new'); // 'new' | 'history'
  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  const todayStr = new Date().toISOString().slice(0, 10);
  const defaultPo = `PO-${new Date().getFullYear().toString().slice(-2)}${String(new Date().getMonth() + 1).padStart(2, '0')}01`;

  const [header, setHeader] = useState({
    purchase_order_no: defaultPo,
    supplier_id: '',
    supplier_address: '',
    show_only_supplier_items: false,
    use_centralized_warehouse: true,
    warehouse: 'Main Warehouse',
    invoice_date: todayStr,
    reference_no: '',
    payment_method: 'mpesa',
  });

  const [rows, setRows] = useState([makeEmptyRow()]);

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 2800);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [supRes, prodRes, purRes] = await Promise.all([
        api.get('suppliers/'),
        api.get('products/'),
        api.get('purchases/'),
      ]);
      setSuppliers(supRes.data);
      setProducts(prodRes.data);
      setPurchases(purRes.data);
      await refreshStats();
    } catch (err) {
      console.error('Failed to load receiving data:', err);
    } finally {
      setLoading(false);
    }
  }, [refreshStats]);

  useEffect(() => {
    loadData();
  }, [loadData, shopVersion]);

  const availableProducts = useMemo(() => {
    if (header.show_only_supplier_items && header.supplier_id) {
      return products.filter((p) => String(p.supplier) === String(header.supplier_id));
    }
    return products;
  }, [products, header.show_only_supplier_items, header.supplier_id]);

  const computedRows = useMemo(() => {
    return rows.map((row) => {
      const qty = Math.max(0, Number(row.quantity) || 0);
      const price = Math.max(0, Number(row.unit_cost) || 0);
      const rate = Math.max(0, Number(row.tax_rate) || 0);
      const lineSub = qty * price;
      const lineTax = Math.round(lineSub * (rate / 100) * 100) / 100;
      const lineTotal = Math.round((lineSub + lineTax) * 100) / 100;
      return { ...row, lineSub, lineTax, lineTotal };
    });
  }, [rows]);

  const subTotal = computedRows.reduce((s, r) => s + r.lineSub, 0);
  const totalTax = computedRows.reduce((s, r) => s + r.lineTax, 0);
  const grandTotal = Math.round((subTotal + totalTax) * 100) / 100;

  const handleSupplierChange = (supId) => {
    const sup = suppliers.find((s) => String(s.id) === String(supId));
    setHeader((prev) => ({
      ...prev,
      supplier_id: supId,
      supplier_address: sup?.location || prev.supplier_address,
    }));
  };

  const handleRowChange = (key, field, value) => {
    setRows((prev) =>
      prev.map((row) => {
        if (row.key !== key) return row;
        const next = { ...row, [field]: value };
        if (field === 'product_id') {
          const prod = products.find((p) => String(p.id) === String(value));
          if (prod) {
            next.unit_cost = String(prod.cost_price || prod.price || 0);
          }
        }
        return next;
      })
    );
  };

  const handleRemoveRow = (key) => {
    setRows((prev) => (prev.length > 1 ? prev.filter((r) => r.key !== key) : [makeEmptyRow()]));
  };

  const handleReset = () => {
    setHeader({
      purchase_order_no: defaultPo,
      supplier_id: '',
      supplier_address: '',
      show_only_supplier_items: false,
      use_centralized_warehouse: true,
      warehouse: 'Main Warehouse',
      invoice_date: todayStr,
      reference_no: '',
      payment_method: 'mpesa',
    });
    setRows([makeEmptyRow()]);
    setErrorMsg('');
  };

  const handleSaveOrder = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (!header.supplier_id) {
      setErrorMsg('Please select a Supplier.');
      return;
    }
    const validItems = rows.filter((r) => r.product_id && Number(r.quantity) > 0);
    if (validItems.length === 0) {
      setErrorMsg('Please add at least one product with quantity greater than 0.');
      return;
    }

    setSaving(true);
    try {
      await api.post('purchases/', {
        supplier_id: Number(header.supplier_id),
        supplier_address: header.supplier_address,
        purchase_order_no: header.purchase_order_no,
        reference_no: header.reference_no,
        use_centralized_warehouse: header.use_centralized_warehouse,
        warehouse: header.warehouse,
        invoice_date: header.invoice_date,
        payment_method: header.payment_method,
        items: validItems.map((r) => ({
          product_id: Number(r.product_id),
          quantity: Number(r.quantity),
          unit_cost: Number(r.unit_cost || 0),
          unit_of_measure: r.unit_of_measure,
          tax_rate: Number(r.tax_rate || 0),
        })),
      });
      handleReset();
      await loadData();
      showToast('Receiving Order saved & stock levels updated!');
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || 'Failed to save receiving order.');
    } finally {
      setSaving(false);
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
            New Receiving Order
          </h3>
          <small className="text-muted">Receive supplier stock, record vendor invoices &amp; update inventory</small>
        </div>

        <div className="d-flex gap-2">
          <button
            type="button"
            className={`bizpoa-pill ${tab === 'new' ? 'active' : ''}`}
            onClick={() => setTab('new')}
          >
            New Receiving Order
          </button>
          <button
            type="button"
            className={`bizpoa-pill ${tab === 'history' ? 'active' : ''}`}
            onClick={() => setTab('history')}
          >
            Receiving History ({purchases.length})
          </button>
        </div>
      </div>

      {tab === 'new' ? (
        <form onSubmit={handleSaveOrder} className="d-flex flex-column gap-3">
          {errorMsg && <div className="alert alert-danger py-2 small mb-0">{errorMsg}</div>}

          {/* Top 2 Cards matching attached Image 1 */}
          <div className="row g-3">
            {/* Supplier Information Card */}
            <div className="col-lg-6">
              <div className="bizpoa-card overflow-hidden h-100">
                <div
                  className="px-3 py-2.5 fw-semibold border-bottom"
                  style={{ backgroundColor: '#F1F5F9', color: '#0F172A', fontSize: '0.92rem' }}
                >
                  Supplier Information
                </div>
                <div className="p-3 d-flex flex-column gap-2.5">
                  <div className="row align-items-center g-2">
                    <label className="col-sm-4 col-form-label col-form-label-sm text-muted fw-medium">
                      Purchase Order #
                    </label>
                    <div className="col-sm-8">
                      <input
                        type="text"
                        list="po-history-list"
                        className="form-control form-control-sm mono-num"
                        placeholder="e.g. PO-1001"
                        value={header.purchase_order_no}
                        onChange={(e) => setHeader({ ...header, purchase_order_no: e.target.value })}
                      />
                      <datalist id="po-history-list">
                        {purchases.slice(0, 8).map((p) => (
                          <option key={p.id} value={p.purchase_order_no || `PO-${1000 + p.id}`} />
                        ))}
                      </datalist>
                    </div>
                  </div>

                  <div className="row align-items-center g-2">
                    <label className="col-sm-4 col-form-label col-form-label-sm text-muted fw-medium">
                      Supplier <span className="text-danger">*</span>
                    </label>
                    <div className="col-sm-8">
                      <select
                        className="form-select form-select-sm"
                        value={header.supplier_id}
                        onChange={(e) => handleSupplierChange(e.target.value)}
                        required
                      >
                        <option value="">Select supplier...</option>
                        {suppliers.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="row align-items-center g-2">
                    <label className="col-sm-4 col-form-label col-form-label-sm text-muted fw-medium">
                      Address <span className="text-danger">*</span>
                    </label>
                    <div className="col-sm-8">
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        placeholder="Supplier address / location"
                        value={header.supplier_address}
                        onChange={(e) => setHeader({ ...header, supplier_address: e.target.value })}
                        required
                      />
                    </div>
                  </div>

                  <div className="row align-items-center g-2">
                    <label className="col-sm-4 col-form-label col-form-label-sm text-muted fw-medium">
                      Show only supplier items
                    </label>
                    <div className="col-sm-8">
                      <input
                        type="checkbox"
                        className="form-check-input"
                        checked={header.show_only_supplier_items}
                        onChange={(e) =>
                          setHeader({ ...header, show_only_supplier_items: e.target.checked })
                        }
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Shipping Information Card */}
            <div className="col-lg-6">
              <div className="bizpoa-card overflow-hidden h-100">
                <div
                  className="px-3 py-2.5 fw-semibold border-bottom"
                  style={{ backgroundColor: '#F1F5F9', color: '#0F172A', fontSize: '0.92rem' }}
                >
                  Shipping Information
                </div>
                <div className="p-3 d-flex flex-column gap-2.5">
                  <div className="row align-items-center g-2">
                    <label className="col-sm-5 col-form-label col-form-label-sm text-muted fw-medium">
                      Use centralized warehouse
                    </label>
                    <div className="col-sm-7">
                      <input
                        type="checkbox"
                        className="form-check-input"
                        checked={header.use_centralized_warehouse}
                        onChange={(e) =>
                          setHeader({ ...header, use_centralized_warehouse: e.target.checked })
                        }
                      />
                    </div>
                  </div>

                  <div className="row align-items-center g-2">
                    <label className="col-sm-5 col-form-label col-form-label-sm text-muted fw-medium">
                      Warehouse <span className="text-danger">*</span>
                    </label>
                    <div className="col-sm-7">
                      <select
                        className="form-select form-select-sm"
                        value={header.warehouse}
                        onChange={(e) => setHeader({ ...header, warehouse: e.target.value })}
                        required
                      >
                        {WAREHOUSE_OPTIONS.map((wh) => (
                          <option key={wh} value={wh}>
                            {wh}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="row align-items-center g-2">
                    <label className="col-sm-5 col-form-label col-form-label-sm text-muted fw-medium">
                      Invoice Date <span className="text-danger">*</span>
                    </label>
                    <div className="col-sm-7">
                      <input
                        type="date"
                        className="form-control form-control-sm mono-num"
                        value={header.invoice_date}
                        onChange={(e) => setHeader({ ...header, invoice_date: e.target.value })}
                        required
                      />
                    </div>
                  </div>

                  <div className="row align-items-center g-2">
                    <label className="col-sm-5 col-form-label col-form-label-sm text-muted fw-medium">
                      Invoice # <span className="text-danger">*</span>
                    </label>
                    <div className="col-sm-7">
                      <input
                        type="text"
                        className="form-control form-control-sm mono-num"
                        placeholder="Vendor invoice number"
                        value={header.reference_no}
                        onChange={(e) => setHeader({ ...header, reference_no: e.target.value })}
                        required
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Line Items Table matching attached Image 1 */}
          <div className="bizpoa-card p-3">
            <div className="table-responsive">
              <table className="table table-bordered align-middle small mb-3">
                <thead className="table-light">
                  <tr>
                    <th style={{ width: 46 }}>No</th>
                    <th style={{ minWidth: 190 }}>Item</th>
                    <th style={{ minWidth: 135 }}>Unit Of Measure</th>
                    <th style={{ minWidth: 130 }}>Purchase Tax</th>
                    <th style={{ width: 90 }}>Qty</th>
                    <th style={{ width: 115 }}>Price</th>
                    <th style={{ width: 100 }}>Tax</th>
                    <th style={{ width: 120 }}>Total Amount</th>
                    <th style={{ width: 70 }} className="text-center">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {computedRows.map((row, index) => (
                    <tr key={row.key}>
                      <td className="mono-num text-center">{index + 1}</td>
                      <td>
                        <select
                          className="form-select form-select-sm border-0 bg-transparent"
                          value={row.product_id}
                          onChange={(e) => handleRowChange(row.key, 'product_id', e.target.value)}
                          required
                        >
                          <option value="">Product Name</option>
                          {availableProducts.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} (Stock: {p.stock})
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <select
                          className="form-select form-select-sm border-0 bg-transparent"
                          value={row.unit_of_measure}
                          onChange={(e) => handleRowChange(row.key, 'unit_of_measure', e.target.value)}
                        >
                          {UOM_OPTIONS.map((u) => (
                            <option key={u} value={u}>
                              {u}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <select
                          className="form-select form-select-sm border-0 bg-transparent"
                          value={row.tax_rate}
                          onChange={(e) => handleRowChange(row.key, 'tax_rate', e.target.value)}
                        >
                          {TAX_OPTIONS.map((t) => (
                            <option key={t.value} value={t.value}>
                              {t.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <input
                          type="number"
                          min="1"
                          className="form-control form-control-sm border-0 mono-num"
                          value={row.quantity}
                          onChange={(e) => handleRowChange(row.key, 'quantity', e.target.value)}
                          required
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          className="form-control form-control-sm border-0 mono-num"
                          value={row.unit_cost}
                          onChange={(e) => handleRowChange(row.key, 'unit_cost', e.target.value)}
                          required
                        />
                      </td>
                      <td className="mono-num text-muted">{row.lineTax.toLocaleString()}</td>
                      <td className="mono-num fw-semibold text-dark">{row.lineTotal.toLocaleString()}</td>
                      <td className="text-center">
                        <button
                          type="button"
                          className="btn btn-sm rounded-2 py-1 px-2"
                          style={{ backgroundColor: '#FEE2E2', color: '#DC2626' }}
                          title="Remove row"
                          onClick={() => handleRemoveRow(row.key)}
                        >
                          <i className="bi bi-trash" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="d-flex flex-wrap justify-content-between align-items-start gap-3">
              <div className="d-flex flex-column gap-2">
                <button
                  type="button"
                  className="btn btn-primary btn-sm rounded-3 fw-semibold px-3 align-self-start"
                  onClick={() => setRows((prev) => [...prev, makeEmptyRow()])}
                >
                  <i className="bi bi-plus-lg me-1" /> Add New Item
                </button>
                <div className="d-flex align-items-center gap-2 mt-1">
                  <label className="small text-muted fw-semibold">Payment Method:</label>
                  <select
                    className="form-select form-select-sm"
                    style={{ width: 130 }}
                    value={header.payment_method}
                    onChange={(e) => setHeader({ ...header, payment_method: e.target.value })}
                  >
                    <option value="mpesa">M-Pesa</option>
                    <option value="cash">Cash</option>
                  </select>
                </div>
              </div>

              {/* Totals Summary Box matching Image 1 */}
              <div className="rounded-3 p-3 ms-auto" style={{ minWidth: 290, backgroundColor: '#F1F5F9' }}>
                <div className="d-flex justify-content-between small text-muted mb-2">
                  <span>Sub Total</span>
                  <span className="mono-num fw-semibold text-dark">{formatMoney(subTotal)}</span>
                </div>
                <div className="d-flex justify-content-between small text-muted mb-2">
                  <span>Tax</span>
                  <span className="mono-num fw-semibold text-dark">{formatMoney(totalTax)}</span>
                </div>
                <div className="d-flex justify-content-between fw-bold border-top pt-2">
                  <span>Total Amount</span>
                  <span className="mono-num text-dark">{formatMoney(grandTotal)}</span>
                </div>
              </div>
            </div>

            <div className="d-flex justify-content-end gap-2 mt-3 pt-2 border-top">
              <button type="submit" className="btn btn-navy btn-sm px-4 py-2 fw-semibold rounded-3" disabled={saving}>
                <i className="bi bi-save me-1" />
                {saving ? 'Saving...' : 'Save'}
              </button>
              <button
                type="button"
                className="btn btn-sm px-4 py-2 fw-semibold rounded-3"
                style={{ backgroundColor: '#F59E0B', color: '#FFFFFF' }}
                onClick={() => navigate('/products')}
              >
                <i className="bi bi-x-lg me-1" /> Close
              </button>
            </div>
          </div>
        </form>
      ) : (
        <div className="bizpoa-card p-3">
          <h6 className="fw-bold mb-3">Saved Receiving Orders</h6>
          {loading ? (
            <div className="p-4 text-center text-muted">Loading receiving orders...</div>
          ) : purchases.length === 0 ? (
            <div className="p-4 text-center text-muted">No receiving orders recorded yet.</div>
          ) : (
            <div className="table-responsive">
              <table className="table table-hover align-middle small mb-0">
                <thead className="table-light">
                  <tr>
                    <th>PO #</th>
                    <th>Supplier</th>
                    <th>Warehouse</th>
                    <th>Invoice #</th>
                    <th>Invoice Date</th>
                    <th>Items</th>
                    <th>Total Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {purchases.map((pur) => (
                    <tr key={pur.id}>
                      <td className="fw-bold mono-num">{pur.purchase_order_no || `PO-${pur.id}`}</td>
                      <td className="fw-semibold">{pur.supplier_name}</td>
                      <td>{pur.warehouse || 'Main Warehouse'}</td>
                      <td className="mono-num">{pur.reference_no || '-'}</td>
                      <td className="mono-num">{pur.invoice_date || '-'}</td>
                      <td className="text-muted">
                        {(pur.items || [])
                          .map((it) => `${it.quantity} ${it.unit_of_measure || 'pcs'} × ${it.product_name}`)
                          .join(', ')}
                      </td>
                      <td className="fw-bold mono-num text-primary">{formatMoney(pur.total_amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default ReceivingPage;
