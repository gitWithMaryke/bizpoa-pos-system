import { useEffect, useState } from 'react';
import api from '../services/api';

const EMPTY_FORM = {
  name: '',
  barcode: '',
  stock: '1',
  price: '',
  cost_price: '',
  category_name: '',
  tags: '',
  description: '',
  image_url: '',
};

function ProductFormModal({ isOpen, onClose, onSaved, product = null }) {
  const isEditing = Boolean(product?.id);
  const [form, setForm] = useState(EMPTY_FORM);
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (product) {
      setForm({
        name: product.name || '',
        barcode: product.barcode || '',
        stock: String(product.stock ?? 0),
        price: String(product.price ?? ''),
        cost_price: String(product.cost_price ?? ''),
        category_name: product.category_name || '',
        tags: product.tags || '',
        description: product.description || '',
        image_url: product.image_url || '',
      });
      setImagePreview(product.display_image || '');
      setImageFile(null);
      setError('');
    } else {
      setForm(EMPTY_FORM);
      setImagePreview('');
      setImageFile(null);
      setError('');
    }
  }, [isOpen, product]);

  if (!isOpen) return null;

  const handleImageChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      setImageFile(file);
      setImagePreview(URL.createObjectURL(file));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const formData = new FormData();
      formData.append('name', form.name.trim());
      formData.append('barcode', form.barcode.trim());
      formData.append('stock', form.stock || '0');
      formData.append('price', form.price || '0');
      formData.append('cost_price', form.cost_price || '0');
      if (form.category_name.trim()) formData.append('category_name', form.category_name.trim());
      formData.append('tags', form.tags);
      formData.append('description', form.description);
      if (form.image_url.trim()) formData.append('image_url', form.image_url.trim());
      if (imageFile) formData.append('image', imageFile);

      if (isEditing) {
        await api.patch(`products/${product.id}/`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
      } else {
        await api.post('products/', formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
      }

      onSaved?.(isEditing);
      onClose();
    } catch (err) {
      setError(err.response?.data?.detail || JSON.stringify(err.response?.data) || 'Failed to save product.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal d-block" tabIndex="-1" style={{ backgroundColor: 'rgba(11,34,57,0.5)' }}>
      <div className="modal-dialog modal-dialog-centered">
        <div className="modal-content rounded-4 border-0 shadow">
          <div className="modal-header border-0 pb-2">
            <h5 className="modal-title fw-bold">
              {isEditing ? `Edit Product — ${product.name}` : 'Add New Product'}
            </h5>
            <button type="button" className="btn-close" onClick={onClose} />
          </div>
          <form onSubmit={handleSubmit}>
            <div className="modal-body pt-0">
              {error && <div className="alert alert-danger py-2 small">{error}</div>}

              <div className="bizpoa-id-dropzone p-3 mb-3">
                {imagePreview ? (
                  <img src={imagePreview} alt="Preview" className="img-fluid rounded-3 mb-2" style={{ maxHeight: 110 }} />
                ) : (
                  <div className="text-muted small py-1">
                    <i className="bi bi-image fs-4 d-block mb-1 text-primary" />
                    Product photo (auto-monogram used if omitted)
                  </div>
                )}
                <input type="file" accept="image/*" className="form-control form-control-sm" onChange={handleImageChange} />
              </div>

              <div className="row g-2">
                <div className="col-md-6">
                  <label className="form-label small fw-semibold">Product Name *</label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    required
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label small fw-semibold">Barcode</label>
                  <input
                    type="text"
                    className="form-control form-control-sm mono-num"
                    value={form.barcode}
                    onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                    placeholder="e.g. 616110000199"
                  />
                </div>
                <div className="col-md-4">
                  <label className="form-label small fw-semibold">Price (KES) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    className="form-control form-control-sm mono-num"
                    value={form.price}
                    onChange={(e) => setForm({ ...form, price: e.target.value })}
                    required
                  />
                </div>
                <div className="col-md-4">
                  <label className="form-label small fw-semibold">Cost Price (KES)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    className="form-control form-control-sm mono-num"
                    value={form.cost_price}
                    onChange={(e) => setForm({ ...form, cost_price: e.target.value })}
                  />
                </div>
                <div className="col-md-4">
                  <label className="form-label small fw-semibold">Stock Qty *</label>
                  <input
                    type="number"
                    min="0"
                    className="form-control form-control-sm mono-num"
                    value={form.stock}
                    onChange={(e) => setForm({ ...form, stock: e.target.value })}
                    required
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label small fw-semibold">Category</label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    value={form.category_name}
                    onChange={(e) => setForm({ ...form, category_name: e.target.value })}
                    placeholder="e.g. Groceries, Beverages"
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label small fw-semibold">Tags</label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    value={form.tags}
                    onChange={(e) => setForm({ ...form, tags: e.target.value })}
                    placeholder="e.g. staple, retail"
                  />
                </div>
                <div className="col-12">
                  <label className="form-label small fw-semibold">Description</label>
                  <textarea
                    rows="2"
                    className="form-control form-control-sm"
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                  />
                </div>
              </div>
            </div>
            <div className="modal-footer border-0">
              <button type="button" className="btn btn-light btn-sm" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary btn-sm px-4 fw-semibold" disabled={saving}>
                {saving ? 'Saving...' : isEditing ? 'Update Product' : 'Save Product'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

export default ProductFormModal;
