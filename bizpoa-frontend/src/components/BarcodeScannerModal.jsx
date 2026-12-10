import { useCallback, useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import api from '../services/api';
import { playBeep } from '../services/audioService';

function BarcodeScannerModal({
  isOpen,
  onClose,
  products = [],
  defaultMode = 'sell',
  onScanResult,
  onProductCreated,
}) {
  const [mode, setMode] = useState(defaultMode);
  const [receiveQty, setReceiveQty] = useState(1);
  const [manualCode, setManualCode] = useState('');
  const [scanHistory, setScanHistory] = useState([]);

  // Camera photo-capture state (capture still image, NOT continuous recording)
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [capturedPreview, setCapturedPreview] = useState('');
  const [capturedFile, setCapturedFile] = useState(null);
  const [decoding, setDecoding] = useState(false);
  const [captureNotice, setCaptureNotice] = useState('');

  // Inline New Product Registration when a captured barcode is not yet in catalog
  const [newProductForm, setNewProductForm] = useState(null);
  const [savingNew, setSavingNew] = useState(false);

  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    setMode(defaultMode);
  }, [defaultMode, isOpen]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  }, []);

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setCapturedPreview('');
      setCapturedFile(null);
      setCaptureNotice('');
      setNewProductForm(null);
    }
    return () => stopCamera();
  }, [isOpen, stopCamera]);

  const handleResolvedCode = useCallback(
    async (rawCode, attachedFile = null) => {
      const code = String(rawCode || '').trim();
      if (!code) return;

      const result = await onScanResult(code, mode, receiveQty);
      const timeLabel = new Date().toLocaleTimeString('en-KE', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      });

      if (result?.ok) {
        playBeep(true);
        setNewProductForm(null);
        setScanHistory((prev) => [{ text: result.message, ok: true, time: timeLabel }, ...prev.slice(0, 3)]);
        setManualCode('');
      } else {
        playBeep(false);
        setScanHistory((prev) => [
          { text: result?.message || `Barcode "${code}" not in catalog yet`, ok: false, time: timeLabel },
          ...prev.slice(0, 3),
        ]);
        // Offer instant new product registration with captured barcode & photo
        setNewProductForm({
          barcode: code,
          name: '',
          price: '',
          cost_price: '',
          stock: String(receiveQty || 1),
          category_name: '',
          photoFile: attachedFile || capturedFile || null,
        });
      }
    },
    [mode, receiveQty, onScanResult, capturedFile]
  );

  const decodeImageFile = useCallback(async (file) => {
    setDecoding(true);
    setCaptureNotice('Reading barcode from captured photo...');
    let detected = '';

    // 1. Try native BarcodeDetector on ImageBitmap if available
    if ('BarcodeDetector' in window && 'createImageBitmap' in window) {
      try {
        const bitmap = await window.createImageBitmap(file);
        const detector = new window.BarcodeDetector({
          formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'qr_code'],
        });
        const hits = await detector.detect(bitmap);
        if (hits.length > 0) detected = hits[0].rawValue;
      } catch {
        // Fallback to Html5Qrcode
      }
    }

    // 2. Fallback to Html5Qrcode file scanner
    if (!detected) {
      try {
        const qr = new Html5Qrcode('bizpoa-file-decoder', { verbose: false });
        detected = await qr.scanFile(file, false);
        qr.clear();
      } catch {
        // Not automatically decoded — user can type barcode right under the captured photo
      }
    }

    setDecoding(false);
    if (detected) {
      setManualCode(detected);
      setCaptureNotice(`Captured barcode: ${detected}`);
      await handleResolvedCode(detected, file);
    } else {
      setCaptureNotice('Photo captured! Enter the barcode digits below to restock or register as a new item.');
    }
  }, [handleResolvedCode]);

  const openCamera = async () => {
    setCameraError('');
    setCaptureNotice('');
    setCapturedPreview('');
    setCapturedFile(null);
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
      setCameraError('Camera unavailable or permission denied. Use "Take / Upload Photo" or enter barcode manually.');
      setCameraOpen(false);
    }
  };

  const capturePhotoFrame = async () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const width = video.videoWidth || 640;
    const height = video.videoHeight || 480;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, width, height);

    stopCamera();

    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    setCapturedPreview(dataUrl);

    canvas.toBlob(
      async (blob) => {
        if (!blob) return;
        const file = new File([blob], `barcode-${Date.now()}.jpg`, { type: 'image/jpeg' });
        setCapturedFile(file);
        await decodeImageFile(file);
      },
      'image/jpeg',
      0.92
    );
  };

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    stopCamera();
    setCapturedFile(file);
    setCapturedPreview(URL.createObjectURL(file));
    await decodeImageFile(file);
  };

  const handleCreateNewProductFromCapture = async (e) => {
    e.preventDefault();
    if (!newProductForm) return;
    setSavingNew(true);
    try {
      const fd = new FormData();
      fd.append('name', newProductForm.name);
      fd.append('barcode', newProductForm.barcode);
      fd.append('price', newProductForm.price || '0');
      fd.append('cost_price', newProductForm.cost_price || '0');
      fd.append('stock', newProductForm.stock || '1');
      if (newProductForm.category_name) fd.append('category_name', newProductForm.category_name);
      if (newProductForm.photoFile) fd.append('image', newProductForm.photoFile);

      const res = await api.post('products/', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      playBeep(true);
      setScanHistory((prev) => [
        { text: `Created & stocked ${res.data.name} (${res.data.stock} units)`, ok: true, time: 'Now' },
        ...prev.slice(0, 3),
      ]);
      setNewProductForm(null);
      setManualCode('');
      setCapturedPreview('');
      setCapturedFile(null);
      setCaptureNotice('');
      onProductCreated?.(res.data, mode);
    } catch (err) {
      setCaptureNotice(err.response?.data?.detail || 'Failed to save new product.');
    } finally {
      setSavingNew(false);
    }
  };

  if (!isOpen) return null;

  const demoItems = products.filter((p) => p.barcode).slice(0, 4);

  return (
    <div className="modal d-block" tabIndex="-1" style={{ backgroundColor: 'rgba(20,32,27,0.5)' }}>
      <div className="modal-dialog modal-dialog-centered modal-dialog-scrollable">
        <div className="modal-content rounded-4 border-0 shadow">
          <div className="modal-header border-0 pb-1">
            <h5 className="modal-title fw-bold">
              <i className="bi bi-camera me-2 text-primary" />
              Capture Barcode &amp; Stock
            </h5>
            <button type="button" className="btn-close" onClick={onClose} />
          </div>

          <div className="modal-body pt-2 d-flex flex-column gap-3">
            {/* Hidden element required by Html5Qrcode file scanner */}
            <div id="bizpoa-file-decoder" style={{ display: 'none' }} />

            {/* Mode Switcher */}
            <div className="p-1 rounded-3 d-grid" style={{ gridTemplateColumns: '1fr 1fr', gap: 6, backgroundColor: '#EEF1EE' }}>
              <button
                type="button"
                className={`btn btn-sm fw-bold rounded-2 ${mode === 'sell' ? 'bg-white shadow-sm text-dark' : 'text-muted border-0'}`}
                onClick={() => setMode('sell')}
              >
                Sell to Cart
              </button>
              <button
                type="button"
                className={`btn btn-sm fw-bold rounded-2 ${mode === 'receive' ? 'bg-white shadow-sm text-dark' : 'text-muted border-0'}`}
                onClick={() => setMode('receive')}
              >
                Add / Receive Stock
              </button>
            </div>

            {mode === 'receive' && (
              <div className="d-flex align-items-center justify-content-between p-2 rounded-3" style={{ backgroundColor: '#DAEEE5' }}>
                <span className="small fw-semibold" style={{ color: '#0F7B5A' }}>
                  Qty per capture:
                </span>
                <div className="d-flex gap-1">
                  {[1, 6, 12, 24].map((qty) => (
                    <button
                      key={qty}
                      type="button"
                      className={`btn btn-sm py-0 px-2 fw-bold ${receiveQty === qty ? 'btn-primary' : 'btn-light border'}`}
                      onClick={() => setReceiveQty(qty)}
                    >
                      +{qty}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Camera Photo Capture Box */}
            <div
              className="rounded-3 overflow-hidden position-relative d-flex flex-column align-items-center justify-content-center p-2"
              style={{ backgroundColor: '#14201B', minHeight: 185 }}
            >
              {cameraOpen ? (
                <>
                  <video ref={videoRef} playsInline muted className="rounded-2" style={{ width: '100%', maxHeight: 220, objectFit: 'cover' }} />
                  <div className="d-flex gap-2 mt-2">
                    <button
                      type="button"
                      className="btn btn-primary btn-sm rounded-pill px-4 fw-bold"
                      onClick={capturePhotoFrame}
                    >
                      <i className="bi bi-camera-fill me-1" /> Capture Photo
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline-light btn-sm rounded-pill px-3"
                      onClick={stopCamera}
                    >
                      Close
                    </button>
                  </div>
                </>
              ) : capturedPreview ? (
                <>
                  <img src={capturedPreview} alt="Captured barcode" className="rounded-2" style={{ maxHeight: 175, maxWidth: '100%', objectFit: 'contain' }} />
                  <div className="d-flex gap-2 mt-2">
                    <button type="button" className="btn btn-primary btn-sm rounded-pill px-3" onClick={openCamera}>
                      <i className="bi bi-arrow-repeat me-1" /> Retake Photo
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline-light btn-sm rounded-pill px-3"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      Upload Another
                    </button>
                  </div>
                </>
              ) : (
                <div className="text-center text-white p-3">
                  <i className="bi bi-camera fs-2 d-block mb-1 opacity-75" />
                  <div className="small opacity-75 mb-3">
                    Take a photo of the barcode to scan existing stock or register a new product
                  </div>
                  <div className="d-flex flex-wrap gap-2 justify-content-center">
                    <button type="button" className="btn btn-primary btn-sm rounded-pill px-3 fw-semibold" onClick={openCamera}>
                      <i className="bi bi-camera-fill me-1" /> Open Camera &amp; Capture
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline-light btn-sm rounded-pill px-3"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <i className="bi bi-image me-1" /> Take / Choose Photo
                    </button>
                  </div>
                </div>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="d-none"
                onChange={handlePhotoUpload}
              />
            </div>

            {cameraError && <div className="small text-warning fw-medium">{cameraError}</div>}
            {captureNotice && (
              <div className="p-2 rounded-3 small fw-medium" style={{ backgroundColor: '#DAEEE5', color: '#0F7B5A' }}>
                {decoding && <span className="spinner-border spinner-border-sm me-2" />}
                {captureNotice}
              </div>
            )}

            {/* Manual / Confirm Barcode Entry */}
            <div className="input-group">
              <input
                type="text"
                className="form-control mono-num"
                placeholder="Enter or confirm barcode digits..."
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleResolvedCode(manualCode)}
              />
              <button
                type="button"
                className="btn btn-primary fw-semibold"
                onClick={() => handleResolvedCode(manualCode)}
              >
                {mode === 'sell' ? 'Find / Sell' : `Add +${receiveQty}`}
              </button>
            </div>

            {/* Inline New Product Registration when captured barcode isn't in catalog */}
            {newProductForm && (
              <form
                onSubmit={handleCreateNewProductFromCapture}
                className="p-3 rounded-3 border d-flex flex-column gap-2"
                style={{ backgroundColor: '#F8FAF9', borderColor: '#B7E1CD' }}
              >
                <div className="d-flex justify-content-between align-items-center">
                  <span className="small fw-bold text-primary">
                    New Barcode Detected — Register &amp; Add Stock
                  </span>
                  <button
                    type="button"
                    className="btn btn-link btn-sm p-0 text-muted text-decoration-none"
                    onClick={() => setNewProductForm(null)}
                  >
                    Dismiss
                  </button>
                </div>

                <div className="row g-2">
                  <div className="col-6">
                    <input
                      type="text"
                      className="form-control form-control-sm mono-num"
                      placeholder="Barcode"
                      value={newProductForm.barcode}
                      onChange={(e) => setNewProductForm({ ...newProductForm, barcode: e.target.value })}
                      required
                    />
                  </div>
                  <div className="col-6">
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      placeholder="Category (e.g. Groceries)"
                      value={newProductForm.category_name}
                      onChange={(e) => setNewProductForm({ ...newProductForm, category_name: e.target.value })}
                    />
                  </div>
                  <div className="col-12">
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      placeholder="Product Name (e.g. Jogoo Flour 2kg)"
                      value={newProductForm.name}
                      onChange={(e) => setNewProductForm({ ...newProductForm, name: e.target.value })}
                      required
                    />
                  </div>
                  <div className="col-4">
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      className="form-control form-control-sm"
                      placeholder="Price (KSH)"
                      value={newProductForm.price}
                      onChange={(e) => setNewProductForm({ ...newProductForm, price: e.target.value })}
                      required
                    />
                  </div>
                  <div className="col-4">
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      className="form-control form-control-sm"
                      placeholder="Cost (KSH)"
                      value={newProductForm.cost_price}
                      onChange={(e) => setNewProductForm({ ...newProductForm, cost_price: e.target.value })}
                    />
                  </div>
                  <div className="col-4">
                    <input
                      type="number"
                      min="1"
                      className="form-control form-control-sm"
                      placeholder="Stock Qty"
                      value={newProductForm.stock}
                      onChange={(e) => setNewProductForm({ ...newProductForm, stock: e.target.value })}
                      required
                    />
                  </div>
                </div>

                <button type="submit" className="btn btn-primary btn-sm fw-bold mt-1" disabled={savingNew}>
                  {savingNew ? 'Saving...' : 'Save New Product & Add Stock'}
                </button>
              </form>
            )}

            {scanHistory.length > 0 && (
              <div className="d-flex flex-column gap-1">
                {scanHistory.map((item, idx) => (
                  <div
                    key={idx}
                    className={`px-2.5 py-1.5 rounded-2 small d-flex justify-content-between ${
                      item.ok ? 'text-success' : 'text-danger'
                    }`}
                    style={{ backgroundColor: item.ok ? '#DAEEE5' : '#F7DCD8', fontSize: '0.76rem' }}
                  >
                    <span className="fw-semibold text-truncate">{item.text}</span>
                    <span className="mono-num opacity-75 ms-2">{item.time}</span>
                  </div>
                ))}
              </div>
            )}

            {demoItems.length > 0 && (
              <div>
                <small className="text-muted d-block mb-1">Quick test barcodes:</small>
                <div className="d-flex flex-wrap gap-1">
                  {demoItems.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className="btn btn-outline-secondary btn-sm rounded-pill"
                      style={{ fontSize: '0.72rem' }}
                      onClick={() => handleResolvedCode(p.barcode)}
                    >
                      {p.name} ({p.barcode})
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default BarcodeScannerModal;
