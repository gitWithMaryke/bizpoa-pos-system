import { usePos } from '../context/PosContext';

function ReceiptModal({
  isOpen,
  onClose,
  sale,
  mpesaInfo,
  cashMeta,
  onConfirmMpesaPaid,
  confirmingMpesa = false,
}) {
  const { settings, formatMoney } = usePos();

  if (!isOpen || !sale) return null;

  const created = sale.created_at ? new Date(sale.created_at) : new Date();
  const dateStr = created.toLocaleDateString('en-KE', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  const timeStr = created.toLocaleTimeString('en-KE', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const statusBadgeClass =
    sale.status === 'paid'
      ? 'text-bg-success'
      : sale.status === 'pending'
      ? 'text-bg-warning'
      : 'text-bg-danger';

  return (
    <div className="modal d-block" tabIndex="-1" style={{ backgroundColor: 'rgba(11,34,57,0.5)' }}>
      <div className="modal-dialog modal-dialog-centered">
        <div className="modal-content rounded-4 border-0 shadow">
          <div className="modal-header border-0 pb-1 no-print">
            <div className="d-flex align-items-center gap-2">
              <h5 className="modal-title fw-bold mb-0">Receipt #{String(sale.id).padStart(4, '0')}</h5>
              <span className={`badge rounded-pill ${statusBadgeClass}`} style={{ fontSize: '0.7rem' }}>
                {String(sale.status || '').toUpperCase()}
              </span>
            </div>
            <button type="button" className="btn-close" onClick={onClose} />
          </div>

          <div className="modal-body pt-2">
            {mpesaInfo && (
              <div
                className="alert py-2 small mb-3 no-print border-0"
                style={{ backgroundColor: '#CCFBF1', color: '#0F766E' }}
              >
                <strong>Safaricom Daraja STK Push:</strong>{' '}
                {mpesaInfo.customer_message || mpesaInfo.response_description || mpesaInfo.error || 'Prompt sent to phone.'}
              </div>
            )}

            <div
              id="thermal-receipt"
              className="rounded-3 p-3 mono-num small"
              style={{
                backgroundColor: '#F8FAFC',
                border: '1px dashed #CBD5E1',
                color: '#0F172A',
              }}
            >
              <div className="text-center fw-bold text-uppercase" style={{ fontSize: '0.95rem' }}>
                {settings.shop_name || 'BizPoa POS'}
              </div>
              <div className="text-center text-muted" style={{ fontSize: '0.72rem' }}>
                {dateStr} · {timeStr}
              </div>
              {sale.receipt_id && (
                <div className="text-center text-muted" style={{ fontSize: '0.72rem' }}>
                  Ref: {sale.receipt_id}
                </div>
              )}

              <div className="my-2" style={{ borderTop: '1px dashed #CBD5E1' }} />

              <div className="d-flex flex-column gap-1">
                {(sale.items || []).map((item) => (
                  <div key={item.id} className="d-flex justify-content-between gap-2">
                    <span className="text-truncate">
                      {item.quantity}x {item.product_name}
                    </span>
                    <span className="fw-semibold text-nowrap">
                      {formatMoney(item.line_total)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="my-2" style={{ borderTop: '1px dashed #CBD5E1' }} />

              {Number(sale.tax_amount || 0) > 0 && (
                <>
                  <div className="d-flex justify-content-between text-muted" style={{ fontSize: '0.75rem' }}>
                    <span>Subtotal</span>
                    <span>{formatMoney(sale.subtotal)}</span>
                  </div>
                  <div className="d-flex justify-content-between text-muted mb-1" style={{ fontSize: '0.75rem' }}>
                    <span>Tax</span>
                    <span>{formatMoney(sale.tax_amount)}</span>
                  </div>
                </>
              )}

              <div className="d-flex justify-content-between fw-bold" style={{ fontSize: '0.95rem' }}>
                <span>TOTAL</span>
                <span>{formatMoney(sale.total_amount)}</span>
              </div>

              <div className="d-flex justify-content-between text-muted mt-1" style={{ fontSize: '0.74rem' }}>
                <span>Paid via</span>
                <span className="text-uppercase fw-semibold">{sale.payment_method}</span>
              </div>

              {sale.payment_method === 'cash' && cashMeta && cashMeta.tendered > 0 && (
                <>
                  <div className="d-flex justify-content-between text-muted" style={{ fontSize: '0.74rem' }}>
                    <span>Cash Tendered</span>
                    <span>{formatMoney(cashMeta.tendered)}</span>
                  </div>
                  <div className="d-flex justify-content-between text-muted" style={{ fontSize: '0.74rem' }}>
                    <span>Change Returned</span>
                    <span>{formatMoney(cashMeta.change)}</span>
                  </div>
                </>
              )}

              <div className="my-2" style={{ borderTop: '1px dashed #CBD5E1' }} />

              <div className="text-center text-muted fst-italic" style={{ fontSize: '0.72rem' }}>
                Asante sana, karibu tena!
              </div>
            </div>

            <div className="d-flex flex-wrap gap-2 justify-content-end mt-3 no-print">
              {sale.status === 'pending' && onConfirmMpesaPaid && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm rounded-3 fw-semibold"
                  disabled={confirmingMpesa}
                  onClick={() => onConfirmMpesaPaid(sale.id)}
                >
                  <i className="bi bi-check-circle me-1" />
                  {confirmingMpesa ? 'Confirming...' : 'Confirm M-Pesa Paid'}
                </button>
              )}
              <button
                type="button"
                className="btn btn-light border btn-sm rounded-3 fw-semibold"
                onClick={() => window.print()}
              >
                <i className="bi bi-printer me-1" /> Print Receipt
              </button>
              <button type="button" className="btn btn-navy btn-sm rounded-3 px-3 fw-semibold" onClick={onClose}>
                <i className="bi bi-check2 me-1" /> Done
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default ReceiptModal;
