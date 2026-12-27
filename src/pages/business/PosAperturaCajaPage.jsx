import React, { useState, useMemo, useEffect } from 'react';
import { useSession } from '../../context/SessionContext';
import { fetchWithAuth } from '../../config/api';
import { 
  FiAlertCircle, 
  FiBox, 
  FiCreditCard, 
  FiFileText, 
} from 'react-icons/fi';
import Modal from '../../components/General/Modal';
import { IconTextButton, ButtonGroup } from '../../components/General/Button';
import Input from '../../components/General/Input';
import { getRoleLabel } from '../../utils/roleLabels';

// Denominaciones del sistema monetario Ecuador (USD)
const MONEDAS = [
  { key: 'moneda_001', label: '$0.01',  valor: 0.01 },
  { key: 'moneda_005', label: '$0.05',  valor: 0.05 },
  { key: 'moneda_010', label: '$0.10', valor: 0.10 },
  { key: 'moneda_025', label: '$0.25', valor: 0.25 },
  { key: 'moneda_050', label: '$0.50', valor: 0.50 },
  { key: 'moneda_100', label: '$1',  valor: 1.00 },
];

const BILLETES = [
  { key: 'billete_1',   label: '$1',   valor: 1   },
  { key: 'billete_5',   label: '$5',   valor: 5   },
  { key: 'billete_10',  label: '$10',  valor: 10  },
  { key: 'billete_20',  label: '$20',  valor: 20  },
  { key: 'billete_50',  label: '$50',  valor: 50  },
  { key: 'billete_100', label: '$100', valor: 100 },
];

const INIT_DENOMS = Object.fromEntries(
  [...MONEDAS, ...BILLETES].map(d => [d.key, ''])
);

function fmt(n) {
  return Number(n).toLocaleString('es-EC', { 
    minimumFractionDigits: 2, 
    maximumFractionDigits: 2 
  });
}

const formatEmissionPointCode = (code) => {
  const normalized = String(code ?? '').trim();
  if (!normalized) return '—';
  return /^\d+$/.test(normalized)
    ? normalized.padStart(3, '0')
    : normalized;
};

// Función para obtener el nombre del usuario
const getNombreUsuario = (user) => {
  if (!user) return 'Usuario no identificado';
  
  const nombre = user.firstName || user.first_name || user.nombre || user.name || '';
  const apellido = user.lastName || user.last_name || user.apellido || '';
  
  if (nombre && apellido) {
    return `${nombre} ${apellido}`.trim();
  }
  
  if (nombre) return nombre;
  if (user.name) return user.name;
  if (user.username) return user.username;
  if (user.email) return user.email;
  
  return 'Usuario';
};

// Función para obtener el email
const getEmailUsuario = (user) => {
  return user?.email || user?.correo || '';
};

export default function AperturaCajaPage({ onAperturaCompleta, onCancel }) {
  const {
    user,
    emissionPoints,
    activeEmissionPointId,
    selectEmissionPoint
  } = useSession();
  
  const nombreUsuario = getNombreUsuario(user);
  const emailUsuario = getEmailUsuario(user);
  const userId = user?.id;
  const roleName = getRoleLabel(
    user?.roleName || user?.role_name || user?.roleCode || user?.role || user?.userType,
    ''
  );
  const availableEmissionPoints = useMemo(
    () => (Array.isArray(emissionPoints) ? emissionPoints : [])
      .filter(point => point && point.available !== false),
    [emissionPoints]
  );
  const [cashEmissionPoints, setCashEmissionPoints] = useState([]);
  useEffect(() => {
    let active = true;
    const loadCashEmissionPoints = async () => {
      try {
        const response = await fetchWithAuth('/auth/me');
        const data = response.ok ? await response.json() : null;
        const sessionPoints = Array.isArray(data?.data?.emissionPoints)
          ? data.data.emissionPoints
          : [];
        if (active) {
          setCashEmissionPoints(
            sessionPoints.filter(point => point?.active !== false &&
              point?.available !== false)
          );
        }
      } catch {
        if (active) setCashEmissionPoints([]);
      }
    };
    loadCashEmissionPoints();
    return () => {
      active = false;
    };
  }, []);
  const availableCashEmissionPoints = cashEmissionPoints.length
    ? cashEmissionPoints
    : availableEmissionPoints;
  const today = new Date().toLocaleDateString('en-CA', { 
    timeZone: 'America/Guayaquil' 
  });

  const [denoms, setDenoms] = useState(INIT_DENOMS);
  const [montoBanca, setMontoBanca] = useState('');
  const [observ, setObserv] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [selectedEmissionPointId, setSelectedEmissionPointId] = useState('');
  const [selectingEmissionPoint, setSelectingEmissionPoint] = useState(false);

  const [montoBancaRaw, setMontoBancaRaw] = useState(''); // texto que muestra el input

  const handleEmissionPointChange = async (pointId) => {
    const previousPointId = selectedEmissionPointId;
    setError('');
    setSelectingEmissionPoint(true);
    try {
      const result = await selectEmissionPoint(pointId);
      if (!result.success) {
        setSelectedEmissionPointId(previousPointId);
        setError(result.error || 'No se pudo seleccionar la caja');
        return;
      }
      setSelectedEmissionPointId(pointId);
    } finally {
      setSelectingEmissionPoint(false);
    }
  };

  // ─── Helper para parsear entrada de dinero ────────────────────────────────
const parseMoneyInput = (value) => {
  // Si está vacío o es null, retorna 0
  if (!value || value === '') return 0;
  
  // Reemplazar comas por punto (por si el usuario usa coma)
  let cleaned = value.replace(/,/g, '.');
  
  // Si contiene un punto, parsear como número normal
  if (cleaned.includes('.')) {
    const num = parseFloat(cleaned);
    // Si no es un número válido, retorna 0
    if (isNaN(num)) return 0;
    // Redondear a 2 decimales para evitar errores de precisión
    return Math.round(num * 100) / 100;
  }
  
  // Si NO tiene punto, interpretar como centavos
  // Ejemplo: "1020" → 10.20
  const cents = parseInt(cleaned, 10);
    if (isNaN(cents)) return 0;
    return cents / 100;
  };

  const totalEfectivo = useMemo(() => {
    let total = 0;
    for (const d of [...MONEDAS, ...BILLETES]) {
      total += (parseInt(denoms[d.key], 10) || 0) * d.valor;
    }
    return total;
  }, [denoms]);

  const totalInicial = totalEfectivo + (parseFloat(montoBanca) || 0);

  const handleDenom = (key, val) => {
    const num = val.replace(/[^0-9]/g, '');
    setDenoms(prev => ({ ...prev, [key]: num }));
  };

  // Manejar cambio de montoBanca con formato
  const handleMontoBancaChange = (val) => {
    // Permitir solo dígitos y un punto decimal
    const cleaned = val.replace(/[^0-9.]/g, '');
    const parts = cleaned.split('.');
    const formatted = parts.length > 1 ? parts[0] + '.' + parts.slice(1).join('') : cleaned;

    // Si no tiene punto, interpretar como centavos (1020 -> 10.20)
    if (!formatted.includes('.')) {
      const cents = parseInt(formatted) || 0;
      setMontoBanca((cents / 100).toFixed(2)); // ✅ CON DOS DECIMALES
    } else {
      const num = parseFloat(formatted) || 0;
      setMontoBanca(num.toFixed(2)); // ✅ CON DOS DECIMALES
    }
  };

  const handleMontoBancaBlur = () => {
    const num = parseFloat(montoBanca) || 0;
    if (num > 0) {
      setMontoBanca(num.toFixed(2));
    } else {
      setMontoBanca('');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);

    try {
      const activePointId = String(activeEmissionPointId || user?.emissionPointId || '');
      if (String(selectedEmissionPointId) !== activePointId) {
        setSelectingEmissionPoint(true);
        const pointSelection = await selectEmissionPoint(selectedEmissionPointId);
        if (!pointSelection.success) {
          throw new Error(pointSelection.error || 'No se pudo conectar la caja seleccionada');
        }
      }

      const body = { 
        date: today,
        user_id: userId,  
        monto_banca: parseFloat(montoBanca) || 0,
        observaciones: observ || null
      };
      
      for (const d of [...MONEDAS, ...BILLETES]) {
        body[d.key] = parseInt(denoms[d.key], 10) || 0;
      }

      const res = await fetchWithAuth('/pos/cash-register/opening', {
        method: 'POST',
        body: JSON.stringify(body),
      });
      
      const data = await res.json();

      if (res.status === 409) {
        onAperturaCompleta(data);
        return;
      }

      if (!res.ok) throw new Error(data?.error || 'Error al guardar apertura');

      onAperturaCompleta(data);

    } catch (err) {
      setError(err.message);
    } finally {
      setSelectingEmissionPoint(false);
      setSaving(false);
    }
  };

  const fechaActual = new Date().toLocaleDateString('es-EC', { 
    weekday: 'long', 
    year: 'numeric', 
    month: 'long', 
    day: 'numeric',
    timeZone: 'America/Guayaquil'
  });

  

  return (
    <Modal
      closeOnOverlayClick={false}
      isOpen={true}
      size="lg"
      onClose={onCancel}
      className="apertura-modal-container"
      overlayClassName="apertura-modal-overlay"
      title={
        <div className="apertura-modal-title">
          <span>Apertura de Caja</span>
          <small>{fechaActual}</small>
        </div>
      }
      closeOnEscape={false}
      footer={
        <ButtonGroup className="apertura-modal-actions">
          <IconTextButton
            variant=""
            size="md"
            outline
            type="button"
            onClick={onCancel}
          >
            Cancelar
          </IconTextButton>
          <IconTextButton
            variant="success"
            size="md"
            type="submit"
            form="apertura-form"
            disabled={saving || selectingEmissionPoint || !selectedEmissionPointId}
            loading={saving}
          >
            {saving ? 'Guardando...' : 'Abrir caja'}
          </IconTextButton>
        </ButtonGroup>
      }
    >
      <form id="apertura-form" onSubmit={handleSubmit} autoComplete="off">
        <div className="apertura-header">
          <div className="apertura-user-info">
            <div className="apertura-user-info-row">
              <div className="apertura-user-name">
                <strong>Usuario:</strong> {nombreUsuario}
                {roleName && (
                  <span className="apertura-user-role">({roleName})</span>
                )}
              </div>
              <div className="apertura-cash-register">
                <label htmlFor="apertura-emission-point">
                  <strong>Caja:</strong>
                </label>
                <select
                  id="apertura-emission-point"
                  className="apertura-cash-register-select"
                  value={selectedEmissionPointId}
                  onChange={(event) => handleEmissionPointChange(event.target.value)}
                  disabled={saving || selectingEmissionPoint || availableCashEmissionPoints.length === 0}
                >
                  <option value="">Selecciona una caja</option>
                  {availableCashEmissionPoints.map(point => (
                    <option key={point.id} value={String(point.id)}>
                      Caja {formatEmissionPointCode(point.code)}{point.description ? ` · ${point.description}` : ''}
                    </option>
                  ))}
                </select>
                {availableCashEmissionPoints.length === 0 && (
                  <small>No hay cajas disponibles en esta sucursal.</small>
                )}
              </div>
            </div>
          </div>
        </div>

        {error && (
          <div className="apertura-error">
            <FiAlertCircle size={16} /> {error}
          </div>
        )}

        <div className="apertura-denominations">
          {[
            { title: 'Monedas', icon: <FiBox size={15} />, items: MONEDAS },
            { title: 'Billetes', icon: <FiCreditCard size={15} />, items: BILLETES },
          ].map(group => (
            <section className="apertura-denomination-panel" key={group.title}>
              <div className="apertura-section-header">
                {group.icon}
                <span>{group.title}</span>
              </div>
              <div className="apertura-denomination-list">
                {group.items.map(d => {
                  const count = parseInt(denoms[d.key], 10) || 0;
                  const subtotal = count * d.valor;
                  return (
                    <div
                      key={d.key}
                      className={`apertura-denom-row ${count > 0 ? 'has-value' : 'is-zero'}`}
                    >
                      <span className="apertura-denom-label">{d.label}</span>
                      <Input
                        type="text"
                        size="sm"
                        inputMode="numeric"
                        placeholder="0"
                        value={denoms[d.key]}
                        onChange={(val) => handleDenom(d.key, val)}
                        className="apertura-denom-input"
                      />
                      <span className="apertura-denom-subtotal">${fmt(subtotal)}</span>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>

        {/* Banco */}
        <div className="apertura-bank-card">
          <div className="apertura-section-header">
            <FiFileText size={14} />
            <span>Monto en banca al iniciar el día</span>
          </div>
          <div className="apertura-bank-input-wrap">
            <span className="apertura-bank-prefix">$</span>
            <Input
              type="text"
              inputMode="numeric"
              placeholder="0.00"
              value={montoBanca}
              onChange={(val) => {
                // Solo permitir dígitos
                let digits = val.replace(/\D/g, '');
                // Limitar a 8 dígitos (máximo $99,999.99)
                if (digits.length > 8) digits = digits.slice(0, 8);
                // Guardar dígitos en bruto
                setMontoBancaRaw(digits);
                // Formatear a dos decimales
                const formatted = digits === '' ? '' : (parseInt(digits, 10) / 100).toFixed(2);
                setMontoBanca(formatted);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Backspace') {
                  const currentRaw = montoBancaRaw || '';
                  if (currentRaw.length === 0) {
                    e.preventDefault();
                    return;
                  }
                  // Si solo queda un dígito, al borrar se limpia todo
                  if (currentRaw.length === 1) {
                    setMontoBancaRaw('');
                    setMontoBanca('');
                    e.preventDefault();
                  }
                }
              }}
              onFocus={(e) => e.target.select()}
              className="input-denom-xs_1"
            />
          </div>
        </div>


        {/* Observaciones */}
        <textarea
          className="apertura-obs"
          placeholder="Observaciones (opcional)"
          value={observ}
          onChange={e => setObserv(e.target.value)}
          rows={2}
        />

        {/* Totales */}
        <div className="apertura-totals">
          <div className="apertura-total-row">
            <span>Total efectivo contado</span>
            <span className="apertura-total-val">${fmt(totalEfectivo)}</span>
          </div>
          <div className="apertura-total-row">
            <span>Monto en banca</span>
            <span className="apertura-total-val">${fmt(parseFloat(montoBanca) || 0)}</span>
          </div>
          <div className="apertura-total-row apertura-total-row--main">
            <span>Total inicial del día</span>
            <span className="apertura-total-val apertura-total-val--main">
              ${fmt(totalInicial)}
            </span>
          </div>
        </div>
      </form>
    </Modal>
  );
}