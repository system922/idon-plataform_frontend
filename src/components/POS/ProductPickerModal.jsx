import React, { useEffect, useRef, useState } from 'react';
import { FiCheck, FiHash, FiSearch } from 'react-icons/fi';
import Modal from '../General/Modal';
import Input from '../General/Input';
import SearchInput from '../General/SearchInput';
import CustomCombobox from '../General/CustomCombobox';
import { ButtonGroup, IconTextButton } from '../General/Button';

export default function ProductPickerModal({
  isOpen,
  onClose,
  barcodeInput,
  onBarcodeChange,
  onBarcodeSubmit,
  searchQuery,
  onSearchChange,
  categories,
  selectedCategory,
  onCategoryChange,
  products,
  onAddProduct,
  error,
  fmt,
  filterLayout = 'pos',
}) {
  const [selectedProductId, setSelectedProductId] = useState(null);
  const [quantity, setQuantity] = useState('1');
  const quantityInputRef = useRef(null);
  const selectedProduct = products.find(product => product.id === selectedProductId);

  useEffect(() => {
    if (!isOpen) return undefined;
    const focusTimer = setTimeout(() => {
      const inputId = filterLayout === 'inventory'
        ? 'pos-product-picker-search'
        : 'pos-product-picker-barcode';
      document.getElementById(inputId)?.focus();
    }, 25);
    return () => clearTimeout(focusTimer);
  }, [filterLayout, isOpen]);

  useEffect(() => {
    if (selectedProduct) quantityInputRef.current?.focus();
  }, [selectedProduct]);

  const selectProduct = (product) => {
    setSelectedProductId(product.id);
    setQuantity('1');
  };

  const addSelectedProduct = () => {
    const quantityToAdd = Number(quantity);
    if (!selectedProduct || !Number.isInteger(quantityToAdd) || quantityToAdd < 1) return;
    if (onAddProduct(selectedProduct, quantityToAdd)) {
      setSelectedProductId(null);
      setQuantity('1');
    }
  };

  const barcodeSearch = (
    <SearchInput
      id="pos-product-picker-barcode"
      value={barcodeInput}
      onChange={onBarcodeChange}
      onSearch={onBarcodeSubmit}
      placeholder="Código de barras"
      ariaLabel="Buscar por código de barras"
      icon={<FiHash size={18} />}
      size="sm"
      clearable
      autoFocus
      className="retail-barcode-input"
    />
  );
  const productSearch = (
    <SearchInput
      value={searchQuery}
      onChange={onSearchChange}
      placeholder="Buscar por nombre, código o SKU"
      ariaLabel="Buscar productos por nombre, código o SKU"
      icon={<FiSearch size={18} />}
      size="sm"
      clearable
      className="retail-search-input"
    />
  );
  const inventorySearch = (
    <Input
      type="text"
      id="pos-product-picker-search"
      value={searchQuery}
      onChange={onSearchChange}
      placeholder="Buscar código, producto o categoría"
      aria-label="Buscar código, producto o categoría"
      icon={<FiSearch size={18} />}
      size="sm"
      clearable
      autoFocus
      className="retail-search-input"
    />
  );
  const categoryFilter = (
    <CustomCombobox
      forceDropup={false}
      className="retail-category-select"
      size="sm"
      options={[
        { value: '', label: 'Todas las categorías' },
        ...categories.map(category => ({
          value: String(category.id),
          label: category.name,
        })),
      ]}
      value={selectedCategory !== null ? String(selectedCategory) : ''}
      onChange={onCategoryChange}
      placeholder="Categoría"
      ariaLabel="Categoría"
    />
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Agregar productos"
      size="xl"
      className="pos-product-picker-modal"
      footer={(
        <div className="pos-product-picker-footer">
          <span>Elige la cantidad antes de agregar; puedes cambiarla después en el carrito.</span>
          <ButtonGroup>
            <IconTextButton variant="primary" size="md" onClick={onClose}>
              <FiCheck size={16} /> Listo
            </IconTextButton>
          </ButtonGroup>
        </div>
      )}
    >
      <div className="pos-product-picker">
        <div className={`retail-search-row pos-product-picker-filters${filterLayout === 'inventory' ? ' pos-product-picker-filters-inventory' : ''}`}>
          {filterLayout === 'inventory' ? (
            <>
              <div className="filter-toolbar-control pos-product-picker-filter-control">
                <span className="filter-toolbar-control-label">Buscar productos</span>
                {inventorySearch}
              </div>
              <span className="filter-toolbar-intro">Filtrar por:</span>
              <div className="filter-toolbar-control pos-product-picker-filter-control">
                <span className="filter-toolbar-control-label">Categoría</span>
                {categoryFilter}
              </div>
            </>
          ) : (
            <>
              <div className="filter-toolbar-control pos-product-picker-filter-control">
                <span className="filter-toolbar-control-label">Código de barras</span>
                {barcodeSearch}
              </div>
              <div className="filter-toolbar-control pos-product-picker-filter-control">
                <span className="filter-toolbar-control-label">Buscar productos</span>
                {productSearch}
              </div>
              <span className="filter-toolbar-intro">Filtrar por:</span>
              <div className="filter-toolbar-control pos-product-picker-filter-control">
                <span className="filter-toolbar-control-label">Categoría</span>
                {categoryFilter}
              </div>
            </>
          )}
        </div>

        <div className="pos-product-picker-count" aria-live="polite">
          {products.length} {products.length === 1 ? 'producto' : 'productos'}
        </div>
        {error && <div className="rcp-msg rcp-msg-error" role="alert">{error}</div>}

        <div className="retail-product-grid">
          {products.length === 0 ? (
            <div className="retail-empty-state">No se encontraron productos</div>
          ) : products.map(product => {
            const isSelected = selectedProductId === product.id;
            const hasStock = Number(product.stock) > 0;
            return (
              <div key={product.id} className="pos-product-picker-item">
                <button
                  type="button"
                  className={`retail-product-card${isSelected ? ' selected' : ''}`}
                  onClick={() => selectProduct(product)}
                  disabled={!hasStock}
                  aria-expanded={isSelected}
                >
                  <div className="retail-product-name">{product.name}</div>
                  {(product.barcode || product.code) && (
                    <div className="retail-product-code">{product.barcode || product.code}</div>
                  )}
                  <div className="retail-product-price">
                    {fmt(product.selling_price + product.iva_amount)}
                  </div>
                  {product.stock !== null && (
                    <div className={`retail-product-stock${product.stock <= 0 ? ' out' : product.stock <= 5 ? ' low' : ''}`}>
                      Stock: {product.stock}
                    </div>
                  )}
                  <span className="pos-product-picker-add-label">
                    {isSelected ? 'Cantidad seleccionada' : 'Elegir cantidad'}
                  </span>
                </button>
                {isSelected && (
                  <div className="pos-product-picker-quantity">
                    <label htmlFor={`pos-product-quantity-${product.id}`}>Cantidad</label>
                    <input
                      ref={quantityInputRef}
                      id={`pos-product-quantity-${product.id}`}
                      type="number"
                      min="1"
                      max={Number(product.stock)}
                      step="1"
                      value={quantity}
                      onChange={event => setQuantity(event.target.value)}
                      onKeyDown={event => {
                        if (event.key === 'Enter') addSelectedProduct();
                      }}
                    />
                    <button
                      type="button"
                      className="pos-product-picker-confirm"
                      onClick={addSelectedProduct}
                      disabled={!Number.isInteger(Number(quantity)) || Number(quantity) < 1}
                    >
                      Agregar
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </Modal>
  );
}
