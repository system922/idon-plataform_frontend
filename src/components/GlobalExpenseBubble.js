// src/components/GlobalExpenseBubble.jsx
import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import ReactDOM from 'react-dom';
import { useLocation } from 'react-router-dom';
import { useDrawer } from '../context/DrawerContext';
import { useSession } from '../context/SessionContext';
import { api } from '../config/api';
import Input from './General/Input';
import CustomCombobox from './General/CustomCombobox';
import { ButtonGroup, IconButton, IconTextButton } from './General/Button';
import { 
  FiAlertCircle, FiRefreshCw, 
  FiX, FiDollarSign 
} from 'react-icons/fi';
import { usePrinterService } from '../services/usePrinterService';
import { usePrintPermission } from '../hooks/usePrintPermission';
import { formatCentsInput } from '../utils/amountInput';

function GlobalExpenseBubble() {
  const { activeCashSession } = useSession();
  const location = useLocation();
  const canManageCashRegisterPrint = usePrintPermission('pos', 'pos.cash_register', 'update');
  const canOpenCashDrawer = location.pathname === '/app/pos/pos.cash_register' &&
    canManageCashRegisterPrint;
  const { pendingExpense, clearExpense } = useDrawer();
  const { openCashDrawer } = usePrinterService({ enabled: canOpenCashDrawer });
  const [expanded, setExpanded] = useState(false);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [categories, setCategories] = useState([]);
  const [loadingCategories, setLoadingCategories] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [anchor, setAnchor] = useState(null);
  const amountInputRef = useRef(null);
  const bubbleRef = useRef(null);
  const dragRef = useRef(null);
  const draggedRef = useRef(false);

  const handlePointerDown = (event) => {
    if (event.button !== 0 || !bubbleRef.current) return;
    if (expanded && !event.target.closest('.bubble-header')) return;
    if (event.target.closest('button, input, select, textarea')) return;

    const rect = bubbleRef.current.getBoundingClientRect();
    draggedRef.current = false;
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
      moved: false,
    };
    bubbleRef.current.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const deltaX = event.clientX - drag.startX;
    const deltaY = event.clientY - drag.startY;
    if (!drag.moved && Math.hypot(deltaX, deltaY) < 5) return;
    drag.moved = true;

    const left = Math.min(
      Math.max(0, window.innerWidth - drag.width),
      Math.max(0, drag.left + deltaX)
    );
    const top = Math.min(
      Math.max(0, window.innerHeight - drag.height),
      Math.max(0, drag.top + deltaY)
    );
    setAnchor({
      right: Math.max(0, window.innerWidth - left - drag.width),
      bottom: Math.max(0, window.innerHeight - top - drag.height),
    });
  };

  const handlePointerEnd = (event) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    draggedRef.current = drag.moved;
    dragRef.current = null;
  };

  const openBubble = () => {
    if (draggedRef.current) {
      draggedRef.current = false;
      return;
    }
    setExpanded(true);
  };

  const toggleBubble = () => {
    if (draggedRef.current) {
      draggedRef.current = false;
      return;
    }
    setExpanded(false);
  };

  const bubbleStyle = anchor
    ? { right: `${anchor.right}px`, bottom: `${anchor.bottom}px` }
    : undefined;

  useLayoutEffect(() => {
    const input = amountInputRef.current;
    if (input && document.activeElement === input) {
      input.setSelectionRange(input.value.length, input.value.length);
    }
  }, [amount]);

  useEffect(() => {
    const keepBubbleInViewport = () => {
      const rect = bubbleRef.current?.getBoundingClientRect();
      if (!rect) return;

      const left = Math.min(Math.max(0, window.innerWidth - rect.width), Math.max(0, rect.left));
      const top = Math.min(Math.max(0, window.innerHeight - rect.height), Math.max(0, rect.top));
      setAnchor({
        right: Math.max(0, window.innerWidth - left - rect.width),
        bottom: Math.max(0, window.innerHeight - top - rect.height),
      });
    };

    window.addEventListener('resize', keepBubbleInViewport);
    return () => window.removeEventListener('resize', keepBubbleInViewport);
  }, []);

  useEffect(() => {
    if (pendingExpense) {
      loadCategories();
    }
  }, [pendingExpense]);

  const loadCategories = async () => {
    setLoadingCategories(true);
    setError('');
    try {
      const response = await api.get('/expense-categories');
      const data = response.data || [];
      setCategories(data);
      if (data.length > 0 && !categoryId) {
        setCategoryId(String(data[0].id));
      }
    } catch (err) {
      console.error('Error cargando categorías:', err);
      setError('Error al cargar categorías');
    } finally {
      setLoadingCategories(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const parsedAmount = Number(amount);
    if (!amount || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Ingresa un monto válido mayor a 0');
      return;
    }
    if (!categoryId) {
      setError('Selecciona una categoría');
      return;
    }
    const cashSessionId = pendingExpense?.cashSessionId ??
      activeCashSession?.session_id ??
      activeCashSession?.id ??
      activeCashSession?.cash_session_id;
    if (!cashSessionId || !pendingExpense?.authorizationMovementId) {
      setError('No se encontró la autorización de retiro vinculada a esta caja. Contacta al administrador.');
      return;
    }

    setSaving(true);
    setError('');
    setSuccess(false);

    try {
      const payload = {
        action: 'purchase_expense',
        amount: parsedAmount,
        description: `Retiro/egreso para compras${reason ? ': ' + reason : ''}`,
        category_id: categoryId,
        session_id: cashSessionId,
        authorization_movement_id: pendingExpense.authorizationMovementId,
      };

      const response = await api.post('/pos/cash-register/drawer-action', payload);

      if (response.data) {
        setSuccess(true);
        
        if (canOpenCashDrawer) {
          try {
            await openCashDrawer();
          } catch (drawerError) {
            console.warn('Error abriendo cajón:', drawerError);
          }
        }

        // Limpiar estado después de un momento
        setTimeout(() => {
          clearExpense();
          setExpanded(false);
          setAmount('');
          setReason('');
          setCategoryId('');
          setSuccess(false);
          if (pendingExpense?.onDoneCallback) {
            pendingExpense.onDoneCallback();
          }
        }, 1500);
      }
    } catch (err) {
      console.error('Error registrando gasto:', err);
      const errorMsg = err?.response?.data?.message || err?.response?.data?.error || err.message || 'Error registrando el gasto';
      setError(errorMsg);
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = async () => {
    const cashSessionId = pendingExpense?.cashSessionId ??
      activeCashSession?.session_id ??
      activeCashSession?.id ??
      activeCashSession?.cash_session_id;
    if (!cashSessionId || !pendingExpense?.authorizationMovementId) {
      setError('No se encontró la autorización pendiente de este retiro.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      await api.post('/pos/cash-register/drawer-action', {
        action: 'cancel_purchase',
        session_id: cashSessionId,
        authorization_movement_id: pendingExpense.authorizationMovementId,
        description: 'Retiro cancelado; no se registró gasto',
      });
    } catch (err) {
      const errorMsg = err?.response?.data?.error || err.message || 'Error cancelando el retiro pendiente';
      setError(errorMsg);
      setSaving(false);
      return;
    }
    setExpanded(false);
    setAmount('');
    setReason('');
    setCategoryId('');
    setError('');
    setSuccess(false);
    clearExpense();
    setSaving(false);
  };

  // Si no hay gasto pendiente, no mostrar nada
  if (!pendingExpense) return null;

  // Estado contraído (burbuja)
  if (!expanded) {
    return ReactDOM.createPortal(
      <div
        ref={bubbleRef}
        className="global-expense-bubble collapsed"
        style={bubbleStyle}
        role="button"
        tabIndex={0}
        aria-label="Arrastra para mover o activa para registrar gasto"
        title="Arrastra para mover"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={() => {
          dragRef.current = null;
          draggedRef.current = false;
        }}
        onClick={openBubble}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            openBubble();
          }
        }}
      >
        <FiAlertCircle size={22} className="bubble-icon" />
        <span className="bubble-text">Registrar gasto</span>
      </div>,
      document.body
    );
  }

  // Estado expandido (formulario)
  return ReactDOM.createPortal(
    <div
      ref={bubbleRef}
      className="global-expense-bubble expanded"
      style={bubbleStyle}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={() => {
        dragRef.current = null;
        draggedRef.current = false;
      }}
    >
      {/* Header */}
      <div className="bubble-header" onClick={toggleBubble}>
        <span className="header-title">REGISTRO DE GASTO</span>
        <IconButton
          variant=""
          ghost
          size="md"
          className="header-close"
          icon={<FiX size={18} />}
          ariaLabel="Minimizar formulario"
          onClick={(event) => {
            event.stopPropagation();
            setExpanded(false);
          }}
        />
      </div>

      {/* Formulario */}
      <form onSubmit={handleSave} className="bubble-form">
        {/* Monto */}
        <div className="form-group">
          <Input
            ref={amountInputRef}
            id="expense-amount"
            label="Monto gastado"
            type="money"
            inputMode="decimal"
            placeholder="0.00"
            value={amount}
            onChange={(value) => setAmount(formatCentsInput(value))}
            disabled={saving}
            required
            size="sm"
            icon={<span aria-hidden="true">$</span>}
          />
        </div>

        {/* Categoría */}
        <div className="form-group">
          <label className="bubble-field-label">Tipo de gasto *</label>
          <CustomCombobox
            ariaLabel="Tipo de gasto"
            options={categories.map((category) => ({
              value: String(category.id),
              label: category.icon ? `${category.icon} ${category.name}` : category.name,
              searchText: category.name,
            }))}
            value={categoryId}
            onChange={setCategoryId}
            placeholder="Selecciona una categoría"
            forceDropup={false}
            size="sm"
            disabled={saving || loadingCategories}
          />
          {loadingCategories && (
            <div className="loading-categories">
              <FiRefreshCw size={12} className="spinning" />
              <span>Cargando categorías...</span>
            </div>
          )}
        </div>

        {/* Comentario */}
        <div className="form-group">
          <Input
            id="expense-reason"
            label="Comentario (opcional)"
            type="textarea"
            placeholder="Ej: Compra de insumos para la cocina"
            value={reason}
            onChange={setReason}
            disabled={saving}
            rows={2}
            size="sm"
          />
        </div>

        {/* Mensajes */}
        {error && (
          <div className="bubble-error">
            <FiAlertCircle size={14} />
            <span>{error}</span>
          </div>
        )}
        {success && (
          <div className="bubble-success">
            <FiAlertCircle size={14} />
            <span>✓ Gasto registrado correctamente</span>
          </div>
        )}

        {/* Botones */}
        <ButtonGroup className="bubble-actions">
          <IconTextButton
            type="submit"
            variant="success"
            size="sm"
            icon={saving ? null : <FiDollarSign size={14} />}
            loading={saving}
            disabled={saving || !amount || !categoryId}
          >
            {saving ? 'Guardando...' : 'Registrar'}
          </IconTextButton>
        </ButtonGroup>
      </form>
    </div>,
    document.body
  );
}

export default GlobalExpenseBubble;