import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Gift,
  History,
  PackageCheck,
  Plus,
  Save,
  Settings,
  Trash2,
  X
} from 'lucide-react';
import PageTemplate from '../../../components/PageTemplate';
import { useSession } from '../../../context/SessionContext';
import Modal from '../../../components/General/Modal';
import CustomCombobox from '../../../components/General/CustomCombobox';
import { ButtonGroup, IconTextButton } from '../../../components/General/Button';
import SearchInput from '../../../components/General/SearchInput';
import BranchFilter from '../../../components/General/BranchFilter';
import ReportExcelButton from '../../../components/ReportExcelGenerator';
import ReportPdfButton from '../../../components/ReportPdfGenerator';
import Table from '../../../components/General/Table';
import { useAlert } from '../../../components/ConfirmContext';
import { fetchWithAuth } from '../../../config/api';
import '../../../styles/General/Components/FilterToolbarLabels.css';
import {
  RetornablesSkeletonMetrics,
  RetornablesSkeletonTable
} from './RetornablesLoadingSkeleton';
import RetornablesDateRangeModal from './RetornablesDateRangeModal';
import './RetornablesPages.css';

const DATE_OPTIONS = [
  { value: 'all', label: 'Todas las fechas' },
  { value: 'day', label: 'Hoy' },
  { value: 'week', label: 'Esta semana' },
  { value: 'month', label: 'Este mes' },
  { value: 'quarter', label: 'Este trimestre' },
  { value: 'year', label: 'Este año' },
  { value: 'custom', label: 'Personalizado' }
];

const readRows = data => Array.isArray(data) ? data : data?.data ?? [];
const dateKey = value => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Guayaquil',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(date);
  return `${parts.find(part => part.type === 'year')?.value}-${parts.find(part => part.type === 'month')?.value}-${parts.find(part => part.type === 'day')?.value}`;
};
const dateLabel = value => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleString('es-EC', { timeZone: 'America/Guayaquil' });
};
const toDateKey = date => date.toISOString().slice(0, 10);
const makeRequestKey = () => window.crypto?.randomUUID?.() ||
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, character => {
    const random = Math.random() * 16 | 0;
    return (character === 'x' ? random : (random & 0x3 | 0x8)).toString(16);
  });
const getErrorMessage = (data, fallback) => data?.message || data?.error || fallback;

export default function RetornablesBonusesPage() {
  const { branches = [], activeBranchId } = useSession();
  const alert = useAlert();
  const alertRef = useRef(alert);
  alertRef.current = alert;
  const redemptionKey = useRef(null);
  const [accounts, setAccounts] = useState([]);
  const [products, setProducts] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [bonusProductId, setBonusProductId] = useState('');
  const [savedBonusProductId, setSavedBonusProductId] = useState('');
  const [thresholdUnits, setThresholdUnits] = useState('100');
  const [savedThresholdUnits, setSavedThresholdUnits] = useState('100');
  const [rewardQuantity, setRewardQuantity] = useState('10');
  const [savedRewardQuantity, setSavedRewardQuantity] = useState('10');
  const [rewardItems, setRewardItems] = useState([{ productId: '', quantity: '10' }]);
  const [savedRewardItems, setSavedRewardItems] = useState([{ productId: '', quantity: '10' }]);
  const [warehouseId, setWarehouseId] = useState('');
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [branchFilter, setBranchFilter] = useState(() =>
    String(activeBranchId || branches[0]?.id || '')
  );
  const [dateRange, setDateRange] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [loading, setLoading] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [redeeming, setRedeeming] = useState(false);
  const [error, setError] = useState('');
  const [historyDistributor, setHistoryDistributor] = useState(null);
  const [history, setHistory] = useState([]);
  const [historyRange, setHistoryRange] = useState('all');
  const [historyStartDate, setHistoryStartDate] = useState('');
  const [historyEndDate, setHistoryEndDate] = useState('');
  const [customDateTarget, setCustomDateTarget] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [redemptionDistributor, setRedemptionDistributor] = useState(null);
  const [redemptionCount, setRedemptionCount] = useState('1');

  useEffect(() => {
    if (!branchFilter && (activeBranchId || branches[0]?.id)) {
      setBranchFilter(String(activeBranchId || branches[0].id));
    }
  }, [activeBranchId, branches, branchFilter]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const branchQuery = branchFilter
        ? `?branch_id=${encodeURIComponent(branchFilter)}`
        : '';
      const [bonusResponse, warehousesResponse, productsResponse, settingsResponse] =
        await Promise.all([
          fetchWithAuth(`/water-distribution/bonuses${branchQuery}`),
          fetchWithAuth(`/water-distribution/warehouses${branchQuery}`),
          fetchWithAuth('/productos'),
          fetchWithAuth(`/water-distribution/bonuses/settings${branchQuery}`)
        ]);
      const [bonusData, warehousesData, productsData, settingsData] = await Promise.all([
        bonusResponse.json(),
        warehousesResponse.json(),
        productsResponse.json(),
        settingsResponse.json()
      ]);
      if (!bonusResponse.ok) throw new Error(getErrorMessage(bonusData, 'No se pudieron cargar las bonificaciones.'));
      if (!warehousesResponse.ok) throw new Error(getErrorMessage(warehousesData, 'No se pudieron cargar las bodegas.'));
      if (!productsResponse.ok) throw new Error(getErrorMessage(productsData, 'No se pudieron cargar los productos.'));
      if (!settingsResponse.ok) throw new Error(getErrorMessage(settingsData, 'No se pudo cargar el producto predeterminado.'));

      const productRows = (Array.isArray(productsData)
        ? productsData
        : productsData?.productos ?? productsData?.data ?? []
      ).filter(product => product.is_active !== false);
      const settings = settingsData.data || {};
      const thresholdNumber = Number(settings.threshold_units) || 100;
      const defaultProduct = productRows.find(product =>
        String(product.id) === String(settings.bonus_product_id)
      );
      const liquidProduct = defaultProduct || productRows.find(product => {
        const label = [product.name, product.product_name, product.description, product.sku, product.code]
          .filter(Boolean).join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
        return label.includes('agua') &&
          !label.includes('envase') &&
          (label.includes('recarga') || label.includes('bidon') || label.includes('botellon'));
      });
      let configuredRewardProducts = settings.reward_products;
      if (typeof configuredRewardProducts === 'string') {
        try {
          configuredRewardProducts = JSON.parse(configuredRewardProducts);
        } catch {
          configuredRewardProducts = [];
        }
      }
      const configuredRewardItems = Array.isArray(configuredRewardProducts)
        ? configuredRewardProducts
            .filter(item => item?.productId)
            .map(item => ({
              productId: String(item.productId),
              quantity: String(Number(item.quantity) || 1)
            }))
        : [];
      const normalizedRewardItems = configuredRewardItems.length
        ? configuredRewardItems
        : [{
            productId: String(settings.bonus_product_id || liquidProduct?.id || ''),
            quantity: String(Number(settings.reward_quantity) || 10)
          }];
      const warehouseRows = readRows(warehousesData)
        .filter(warehouse => warehouse.active !== false);

      setAccounts(readRows(bonusData).map(account => {
        const balanceUnits = Number(account.balance_units) || 0;
        const remainder = balanceUnits % thresholdNumber;
        return {
          ...account,
          balance_units: balanceUnits,
          total_accrued_units: Number(account.total_accrued_units) || 0,
          bonusesAvailable: Math.floor(balanceUnits / thresholdNumber),
          unitsToNextBonus: balanceUnits === 0
            ? thresholdNumber
            : (remainder === 0 ? 0 : thresholdNumber - remainder),
          bonus_quantity_delivered: Number(account.bonus_quantity_delivered) || 0,
          lastActivityKey: dateKey(account.last_activity)
        };
      }));
      setWarehouses(warehouseRows);
      setProducts(productRows);
      setWarehouseId(current => warehouseRows.some(warehouse => String(warehouse.id) === current)
        ? current
        : String(warehouseRows[0]?.id || ''));
      setBonusProductId(String(settings.configured_bonus_product_id || liquidProduct?.id || ''));
      setSavedBonusProductId(String(settings.configured_bonus_product_id || ''));
      const thresholdText = String(Number(settings.threshold_units) || 100);
      const rewardQty = String(Number(settings.reward_quantity) || 10);
      setThresholdUnits(thresholdText);
      setSavedThresholdUnits(thresholdText);
      setRewardQuantity(rewardQty);
      setSavedRewardQuantity(rewardQty);
      setRewardItems(normalizedRewardItems);
      setSavedRewardItems(normalizedRewardItems);
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  }, [branchFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredAccounts = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    const todayKey = dateKey(new Date());
    const [year, month, day] = todayKey.split('-').map(Number);
    const today = new Date(Date.UTC(year, month - 1, day));
    let from = '';
    let to = '';
    if (dateRange === 'day') {
      from = todayKey;
      to = todayKey;
    } else if (dateRange === 'week') {
      const start = new Date(today);
      const weekday = start.getUTCDay();
      start.setUTCDate(start.getUTCDate() - (weekday === 0 ? 6 : weekday - 1));
      const end = new Date(start);
      end.setUTCDate(end.getUTCDate() + 6);
      from = toDateKey(start);
      to = toDateKey(end);
    } else if (dateRange === 'month') {
      from = toDateKey(new Date(Date.UTC(year, month - 1, 1)));
      to = toDateKey(new Date(Date.UTC(year, month, 0)));
    } else if (dateRange === 'quarter') {
      const quarterStartMonth = Math.floor((month - 1) / 3) * 3;
      from = toDateKey(new Date(Date.UTC(year, quarterStartMonth, 1)));
      to = toDateKey(new Date(Date.UTC(year, quarterStartMonth + 3, 0)));
    } else if (dateRange === 'year') {
      from = toDateKey(new Date(Date.UTC(year, 0, 1)));
      to = toDateKey(new Date(Date.UTC(year, 12, 0)));
    } else if (dateRange === 'custom') {
      from = startDate;
      to = endDate;
    }

    return accounts.filter(account => {
      if (query && !`${account.customer_name || ''} ${account.document_number || ''}`.toLocaleLowerCase().includes(query)) {
        return false;
      }
      if (dateRange !== 'all' && (
        !account.lastActivityKey ||
        (from && account.lastActivityKey < from) ||
        (to && account.lastActivityKey > to)
      )) return false;
      return true;
    });
  }, [accounts, search, dateRange, startDate, endDate]);

  const loadHistory = useCallback(async distributor => {
    if (!distributor) return;
    setHistoryLoading(true);
    try {
      const params = new URLSearchParams();
      if (historyRange === 'custom') {
        if (historyStartDate) params.set('from', historyStartDate);
        if (historyEndDate) params.set('to', historyEndDate);
      } else if (historyRange !== 'all') {
        const todayKey = dateKey(new Date());
        const [year, month, day] = todayKey.split('-').map(Number);
        const today = new Date(Date.UTC(year, month - 1, day));
        let from = todayKey;
        let to = todayKey;
        if (historyRange === 'week') {
          const start = new Date(today);
          const weekday = start.getUTCDay();
          start.setUTCDate(start.getUTCDate() - (weekday === 0 ? 6 : weekday - 1));
          const end = new Date(start);
          end.setUTCDate(end.getUTCDate() + 6);
          from = toDateKey(start);
          to = toDateKey(end);
        } else if (historyRange === 'month') {
          from = toDateKey(new Date(Date.UTC(year, month - 1, 1)));
          to = toDateKey(new Date(Date.UTC(year, month, 0)));
        } else if (historyRange === 'quarter') {
          const quarterStartMonth = Math.floor((month - 1) / 3) * 3;
          from = toDateKey(new Date(Date.UTC(year, quarterStartMonth, 1)));
          to = toDateKey(new Date(Date.UTC(year, quarterStartMonth + 3, 0)));
        } else if (historyRange === 'year') {
          from = toDateKey(new Date(Date.UTC(year, 0, 1)));
          to = toDateKey(new Date(Date.UTC(year, 12, 0)));
        }
        params.set('from', from);
        params.set('to', to);
      }
      const query = params.toString();
      const branchQuery = branchFilter
        ? `${query ? '&' : ''}branch_id=${encodeURIComponent(branchFilter)}`
        : '';
      const response = await fetchWithAuth(
        `/water-distribution/bonuses/${distributor.customer_id}/history${query || branchQuery ? `?${query}${branchQuery}` : ''}`
      );
      const data = await response.json();
      if (!response.ok) throw new Error(getErrorMessage(data, 'No se pudo cargar el historial.'));
      setHistory(data.data?.movements || []);
    } catch (historyError) {
      await alertRef.current.error(historyError.message);
    } finally {
      setHistoryLoading(false);
    }
  }, [branchFilter, historyEndDate, historyRange, historyStartDate]);

  useEffect(() => {
    if (historyDistributor) loadHistory(historyDistributor);
  }, [historyDistributor, loadHistory]);

  const saveDefaultProduct = async () => {
    const threshold = Number(thresholdUnits);
    const normalizedRewards = rewardItems
      .filter(item => item.productId)
      .map(item => ({
        productId: item.productId,
        quantity: Number(item.quantity)
      }))
      .filter(item => Number.isSafeInteger(item.quantity) && item.quantity > 0);
    const rewardQty = normalizedRewards.reduce((sum, item) => sum + item.quantity, 0);
    if (!Number.isSafeInteger(threshold) || threshold < 1 ||
        !Number.isSafeInteger(rewardQty) || rewardQty < 1 ||
        normalizedRewards.length === 0 ||
        normalizedRewards.length !== rewardItems.length) {
      await alert.error('Configura el umbral, la cantidad de bonificación y al menos un producto válido.');
      return;
    }
    setSavingSettings(true);
    try {
      const response = await fetchWithAuth(
        `/water-distribution/bonuses/settings?branch_id=${encodeURIComponent(branchFilter || activeBranchId || '')}`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            bonusProductId: normalizedRewards[0].productId,
            thresholdUnits: threshold,
            rewardQuantity: rewardQty,
            rewardProducts: normalizedRewards,
            branch_id: branchFilter || activeBranchId
          })
        }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(getErrorMessage(data, 'No se pudo guardar el producto predeterminado.'));
      setSavedBonusProductId(normalizedRewards[0].productId);
      setSavedThresholdUnits(String(threshold));
      setSavedRewardQuantity(String(rewardQty));
      setBonusProductId(normalizedRewards[0].productId);
      setSavedRewardItems(normalizedRewards.map(item => ({
        productId: item.productId,
        quantity: String(item.quantity)
      })));
      setSettingsModalOpen(false);
      await alert.success('Configuración de bonificaciones guardada.');
    } catch (saveError) {
      await alert.error(saveError.message);
    } finally {
      setSavingSettings(false);
    }
  };

  const redeemBonus = async () => {
    const count = Number(redemptionCount);
    if (!redemptionDistributor || !bonusProductId || !warehouseId ||
        !Number.isSafeInteger(count) || count < 1 ||
        count > redemptionDistributor.bonusesAvailable ||
        count * (Number(thresholdUnits) || 100) > Number(redemptionDistributor.balance_units || 0)) {
      await alert.error('Revisa el producto, la bodega y la cantidad de bonificaciones disponibles.');
      return;
    }
    const requestSignature = [
      redemptionDistributor.customer_id,
      count,
      bonusProductId,
      warehouseId,
      branchFilter
    ].join(':');
    if (redemptionKey.current?.signature !== requestSignature) {
      redemptionKey.current = { signature: requestSignature, key: makeRequestKey() };
    }

    setRedeeming(true);
    try {
      const response = await fetchWithAuth(
        `/water-distribution/bonuses/${redemptionDistributor.customer_id}/redeem?branch_id=${encodeURIComponent(branchFilter || activeBranchId || '')}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            bonusCount: count,
            productId: bonusProductId,
            warehouseId,
            branch_id: branchFilter || activeBranchId,
            idempotencyKey: redemptionKey.current.key
          })
        }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(getErrorMessage(data, 'No se pudo entregar la bonificación.'));
      redemptionKey.current = null;
      setRedemptionDistributor(null);
      const rewardSummary = rewardItems
        .filter(item => item.productId)
        .map(item => `${count * (Number(item.quantity) || 0)} unidad(es)`)
        .join(' + ');
      await alert.success(
        `${rewardSummary || 'Productos'} entregados; se descontaron ${count * (Number(thresholdUnits) || 100)} unidades acumuladas.`,
        'Bonificación entregada'
      );
      await loadData();
    } catch (redeemError) {
      await alert.error(redeemError.message);
    } finally {
      setRedeeming(false);
    }
  };

  const columns = [
    { key: 'customer_name', label: 'Distribuidor' },
    {
      key: 'total_accrued_units',
      label: 'U. Acumuladas',
      align: 'right'
    },
    {
      key: 'balance_units',
      label: 'Saldo actual',
      align: 'right',
      render: account => `${account.balance_units} / ${thresholdUnits || 100}`
    },
    {
      key: 'bonusesAvailable',
      label: 'Bonificaciones disponibles',
      align: 'right',
      render: account => `${account.bonusesAvailable}`
    },
    {
      key: 'unitsToNextBonus',
      label: 'Para la siguiente',
      align: 'right',
      render: account => `${account.unitsToNextBonus} unidad(es)`
    },
    {
      key: 'bonus_quantity_delivered',
      label: 'Unidades regaladas',
      align: 'right'
    },
    {
      key: 'actions',
      label: 'Acciones',
      align: 'center',
      render: account => (
        <ButtonGroup>
          <IconTextButton
            variant="blue"
            size="sm"
            inline={true}
            icon={<History size={12} />}
            onClick={() => {
              setHistoryRange('all');
              setHistoryStartDate('');
              setHistoryEndDate('');
              setHistoryDistributor(account);
            }}
            title="Ver historial de bonificaciones"
          >
            Historial
          </IconTextButton>
          <IconTextButton
            variant="blue"
            size="sm"
            inline={true}
            icon={<Gift size={12} />}
            onClick={() => {
              setRedemptionCount('1');
              setRedemptionDistributor(account);
            }}
            disabled={account.bonusesAvailable < 1}
            title="Entregar unidades de bonificación"
          >
            Entregar
          </IconTextButton>
        </ButtonGroup>
      )
    }
  ];

  const totalUnits = filteredAccounts.reduce((sum, account) => sum + account.balance_units, 0);
  const totalBonuses = filteredAccounts.reduce((sum, account) => sum + account.bonusesAvailable, 0);
  const totalGifted = filteredAccounts.reduce(
    (sum, account) => sum + account.bonus_quantity_delivered,
    0
  );
  const exportConfig = useMemo(() => {
    if (!filteredAccounts.length) return null;

    return {
      title: 'Bonificaciones de activos retornables',
      subtitle: `${filteredAccounts.length} distribuidores`,
      period: dateRange === 'custom'
        ? `${startDate} - ${endDate}`
        : DATE_OPTIONS.find(option => option.value === dateRange)?.label || 'Todas las fechas',
      filename: 'bonificaciones_activos_retornables',
      kpis: [
        { label: 'Distribuidores', value: filteredAccounts.length, formatter: value => String(value) },
        { label: 'Saldo acumulado', value: totalUnits, formatter: value => String(value) },
        { label: 'Bonos disponibles', value: totalBonuses, formatter: value => String(value) },
        { label: 'Unidades entregadas', value: totalGifted, formatter: value => String(value) }
      ],
      sections: [{
        title: 'Registros filtrados',
        columns: [
          { label: 'Distribuidor', key: 'customer_name', width: 30 },
          { label: 'Unidades acumuladas', key: 'total_accrued_units', width: 22 },
          { label: 'Saldo actual', key: 'balance', width: 15 },
          { label: 'Bonos disponibles', key: 'bonuses_available', width: 18 },
          { label: 'Unidades gratis', key: 'bonus_units', width: 18 },
          { label: 'Para próximo bono', key: 'units_to_next_bonus', width: 18 },
          { label: 'Unidades entregadas', key: 'units_gifted', width: 18 }
        ],
        rows: filteredAccounts.map(account => ({
          customer_name: account.customer_name || '—',
          total_accrued_units: account.total_accrued_units,
          balance: `${account.balance_units} / ${thresholdUnits || 100}`,
          bonuses_available: account.bonusesAvailable,
          bonus_units: account.bonusesAvailable * rewardItems.reduce(
            (sum, item) => sum + (Number(item.quantity) || 0),
            0
          ),
          units_to_next_bonus: account.unitsToNextBonus,
          units_gifted: account.bonus_quantity_delivered
        })),
        showTotals: false
      }]
    };
  }, [filteredAccounts, totalUnits, totalBonuses, totalGifted, dateRange, startDate, endDate, rewardItems]);

  const toolbar = (
    <div className="compact-page-toolbar retornables-bonuses-toolbar">
      <div className="compact-page-search-control filter-toolbar-control">
        <span className="filter-toolbar-control-label">Buscar bonificaciones</span>
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Buscar distribuidor o cédula/RUC..."
          size="sm"
          variant="bordered"
          className="compact-page-search retornables-bonuses-toolbar__search"
          onClear={() => setSearch('')}
          autoFocus={false}
        />
      </div>
      <span className="filter-toolbar-intro">Filtrar por:</span>
      {branches.length > 1 && (
        <div className="filter-toolbar-control">
          <span className="filter-toolbar-control-label">Sucursal</span>
          <BranchFilter
            value={branchFilter}
            onChange={setBranchFilter}
            includeAll={false}
            className="compact-page-filter"
          />
        </div>
      )}
      <label className="compact-page-period filter-toolbar-control">
        <span>Período</span>
        <CustomCombobox
          forceDropup={false}
          options={DATE_OPTIONS}
          value={dateRange}
          onChange={value => {
            if (value === 'custom') {
              setCustomDateTarget('main');
              return;
            }
            setDateRange(value);
            setStartDate('');
            setEndDate('');
          }}
          placeholder="Todas las fechas"
          filterable={false}
          size="sm"
          className="compact-page-filter"
        />
      </label>
      {(search || dateRange !== 'all' || startDate || endDate) && (
        <IconTextButton
          variant=""
          size="sm"
          onClick={() => {
            setSearch('');
            setDateRange('all');
            setStartDate('');
            setEndDate('');
            setCustomDateTarget(null);
          }}
        >
          <X size={14} />
          Limpiar
        </IconTextButton>
      )}
      <IconTextButton
        variant="primary"
        size="sm"
        icon={<Settings size={14} />}
        onClick={() => setSettingsModalOpen(true)}
      >
        Configurar bonificación
      </IconTextButton>
      <ButtonGroup>
        <ReportExcelButton config={exportConfig} />
        <ReportPdfButton customConfig={exportConfig} />
      </ButtonGroup>
    </div>
  );

  const productOptions = products.map(product => ({
    value: String(product.id),
    label: product.name || product.product_name || product.code || 'Producto'
  }));
  const warehouseOptions = warehouses.map(warehouse => ({
    value: String(warehouse.id),
    label: warehouse.name || warehouse.warehouse_name || `Bodega ${warehouse.id}`
  }));
  const canSaveBonusConfig = Number.isSafeInteger(Number(thresholdUnits)) &&
    Number(thresholdUnits) > 0 &&
    rewardItems.length > 0 &&
    rewardItems.every(item =>
      item.productId &&
      Number.isSafeInteger(Number(item.quantity)) &&
      Number(item.quantity) > 0
    );
  const redemptionCountNumber = Number(redemptionCount);
  const redemptionUnitsRequired = Number.isSafeInteger(redemptionCountNumber) &&
    redemptionCountNumber > 0
    ? redemptionCountNumber * (Number(thresholdUnits) || 100)
    : 0;
  const canConfirmRedemption = Boolean(redemptionDistributor) &&
    Number.isSafeInteger(redemptionCountNumber) &&
    redemptionCountNumber > 0 &&
    redemptionCountNumber <= Number(redemptionDistributor.bonusesAvailable || 0) &&
    redemptionUnitsRequired <= Number(redemptionDistributor.balance_units || 0) &&
    Boolean(warehouseId) &&
    rewardItems.some(item => item.productId);
  const closeSettingsModal = () => {
    if (savingSettings) return;
    setThresholdUnits(savedThresholdUnits);
    setRewardItems(savedRewardItems);
    setSettingsModalOpen(false);
  };

  return (
    <PageTemplate
      title="Bonificaciones"
      subtitle={`Acumula 1 unidad por cada unidad líquida neta. Cada ${thresholdUnits || 100} unidades generan una bonificación configurable.`}
      theme="business"
      className="retornables-page retornables-bonuses-page"
      loading={loading}
      loadingContent={(
        <div className="retornables-page retornables-bonuses-page retornables-skeleton" aria-label="Cargando bonificaciones" aria-busy="true">
          <RetornablesSkeletonMetrics count={4} />
          <RetornablesSkeletonTable columns={7} rows={6} />
        </div>
      )}
      error={error}
      onRetry={loadData}
    >
      <section className="retornables-bonuses-metrics" aria-label="Resumen de bonificaciones">
        <article>
          <span>Distribuidores</span>
          <strong>{filteredAccounts.length}</strong>
        </article>
        <article>
          <span>Saldo acumulado</span>
          <strong>{totalUnits}</strong>
        </article>
        <article>
          <span>Bonos disponibles</span>
          <strong>{totalBonuses}</strong>
        </article>
        <article>
          <span>Unidades entregadas</span>
          <strong>{totalGifted}</strong>
        </article>
      </section>

      <Table
        data={filteredAccounts}
        columns={columns}
        keyField="customer_id"
        title="Bonificaciones disponibles"
        subtitle={`${filteredAccounts.length} distribuidores en el período seleccionado`}
        searchable={false}
        toolbar={toolbar}
        loading={loading}
        itemsPerPage={itemsPerPage}
        onItemsPerPageChange={setItemsPerPage}
        className="retornables-bonuses-table compact-page-table"
        compact={true}
        emptyMessage="Aún no hay rutas liquidadas con unidades elegibles para bonificación."
      />

      <Modal
        isOpen={settingsModalOpen}
        onClose={closeSettingsModal}
        title="Configurar bonificación"
        size="md"
        className="retornables-bonuses-config-modal"
        closeOnOverlayClick={!savingSettings}
        closeOnEscape={!savingSettings}
        footer={(
          <div className="retornables-bonuses-modal__footer">
            <IconTextButton
              variant=""
              size="sm"
              icon={<X size={14} />}
              onClick={closeSettingsModal}
              disabled={savingSettings}
            >
              Cancelar
            </IconTextButton>
            <IconTextButton
              variant="primary"
              size="sm"
              icon={<Save size={14} />}
              onClick={saveDefaultProduct}
              loading={savingSettings}
              disabled={savingSettings || !canSaveBonusConfig}
            >
              Guardar predeterminado
            </IconTextButton>
          </div>
        )}
      >
        <div className="retornables-bonuses-config-modal__content">
          <p>Define cuánto acumula cada distribuidor y qué productos recibe.</p>
          <div className="retornables-bonuses-config">
            <label className="retornables-bonuses-config__threshold">
              <span>Unidades acumuladas</span>
              <input
                type="number"
                min="1"
                step="1"
                value={thresholdUnits}
                onChange={event => setThresholdUnits(event.target.value)}
                aria-label="Unidades acumuladas para otorgar una bonificación"
              />
            </label>
            <div className="retornables-bonuses-rewards">
              <span className="retornables-bonuses-rewards__label">Productos que se entregan</span>
              {rewardItems.map((item, index) => (
                <div className="retornables-bonuses-reward-row" key={`${index}-${item.productId}`}>
                  <CustomCombobox forceDropup={false}
                    options={productOptions}
                    value={item.productId}
                    onChange={value => setRewardItems(current => current.map((reward, rewardIndex) =>
                      rewardIndex === index ? { ...reward, productId: value } : reward
                    ))}
                    placeholder="Producto"
                    filterable
                    size="sm"
                    className="retornables-bonuses-reward-product"
                  />
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={item.quantity}
                    onChange={event => setRewardItems(current => current.map((reward, rewardIndex) =>
                      rewardIndex === index ? { ...reward, quantity: event.target.value } : reward
                    ))}
                    aria-label="Cantidad del producto"
                    className="retornables-bonuses-reward-quantity"
                  />
                  {rewardItems.length > 1 && (
                    <IconTextButton
                      variant="danger"
                      size="sm"
                      icon={<Trash2 size={14} />}
                      onClick={() => setRewardItems(current =>
                        current.filter((_, rewardIndex) => rewardIndex !== index)
                      )}
                      title="Eliminar producto"
                    >
                      Quitar
                    </IconTextButton>
                  )}
                </div>
              ))}
              <IconTextButton
                variant=""
                size="sm"
                icon={<Plus size={14} />}
                onClick={() => setRewardItems(current => [
                  ...current,
                  { productId: '', quantity: '1' }
                ])}
              >
                Agregar producto
              </IconTextButton>
            </div>
          </div>
        </div>
      </Modal>

      <RetornablesDateRangeModal
        isOpen={Boolean(customDateTarget)}
        startDate={customDateTarget === 'history' ? historyStartDate : startDate}
        endDate={customDateTarget === 'history' ? historyEndDate : endDate}
        onClose={() => setCustomDateTarget(null)}
        onApply={(start, end) => {
          if (customDateTarget === 'history') {
            setHistoryStartDate(start);
            setHistoryEndDate(end);
            setHistoryRange('custom');
          } else {
            setStartDate(start);
            setEndDate(end);
            setDateRange('custom');
          }
          setCustomDateTarget(null);
        }}
      />

      <Modal
        isOpen={Boolean(historyDistributor)}
        onClose={() => setHistoryDistributor(null)}
        title={`Historial de ${historyDistributor?.customer_name || 'distribuidor'}`}
        size="xl"
        className="retornables-bonuses-modal"
      >
        <Table
          data={history}
          keyField="id"
          title="Movimientos de bonificación"
          subtitle={`${history.length} ${history.length === 1 ? 'movimiento' : 'movimientos'}`}
          toolbar={(
            <div className="compact-page-toolbar retornables-bonuses-history-filters">
              <label className="compact-page-period">
                <span>Período</span>
                <CustomCombobox
                  forceDropup={false}
                  options={DATE_OPTIONS}
                  value={historyRange}
                  onChange={value => {
                    if (value === 'custom') {
                      setCustomDateTarget('history');
                      return;
                    }
                    setHistoryRange(value);
                    setHistoryStartDate('');
                    setHistoryEndDate('');
                  }}
                  placeholder="Todas las fechas"
                  filterable={false}
                  size="sm"
                  className="compact-page-filter"
                />
              </label>
              {(historyRange !== 'all' || historyStartDate || historyEndDate) && (
                <IconTextButton
                  variant=""
                  size="sm"
                  onClick={() => {
                    setHistoryRange('all');
                    setHistoryStartDate('');
                    setHistoryEndDate('');
                    if (customDateTarget === 'history') setCustomDateTarget(null);
                  }}
                >
                  <X size={14} />
                  Limpiar
                </IconTextButton>
              )}
            </div>
          )}
          loading={historyLoading}
          searchable={false}
          className="compact-page-table"
          compact={true}
          pagination
          itemsPerPage={10}
          emptyMessage="No hay movimientos de bonificación en este período."
          columns={[
            {
              key: 'entry_type',
              label: 'Movimiento',
              render: movement => movement.entry_type === 'accrual' ? 'Acumulación' : 'Entrega'
            },
            {
              key: 'eligible_units',
              label: 'Unidades elegibles',
              align: 'right',
              render: movement => movement.entry_type === 'accrual'
                ? `+${movement.eligible_units}`
                : movement.eligible_units
            },
            {
              key: 'bonus_quantity',
              label: 'Producto regalado',
              render: movement => movement.entry_type === 'redemption'
                ? `${movement.bonus_quantity} × ${movement.product_name || 'Producto'}`
                : '—'
            },
            { key: 'warehouse_name', label: 'Bodega' },
            {
              key: 'created_at',
              label: 'Fecha',
              render: movement => dateLabel(movement.created_at)
            }
          ]}
        />
      </Modal>

      <Modal
        isOpen={Boolean(redemptionDistributor)}
        onClose={() => !redeeming && setRedemptionDistributor(null)}
        title="Entregar bonificación"
        size="md"
        className="retornables-bonuses-modal"
        footer={
          <div className="retornables-bonuses-modal__footer">
            <IconTextButton variant="" onClick={() => setRedemptionDistributor(null)} disabled={redeeming}>
              <X size={15} />
              Cancelar
            </IconTextButton>
            <IconTextButton
              variant="primary"
              onClick={redeemBonus}
              loading={redeeming}
              disabled={redeeming || !canConfirmRedemption}
            >
              <PackageCheck size={16} />
              Confirmar entrega
            </IconTextButton>
          </div>
        }
      >
        <div className="retornables-bonuses-redemption">
          <p>
            Distribuidor: <strong>{redemptionDistributor?.customer_name}</strong>
          </p>
          <p>
            Disponible: <strong>{redemptionDistributor?.bonusesAvailable || 0}</strong> bonificación(es)
            {' '}({redemptionDistributor?.balance_units || 0} unidades acumuladas).
          </p>
          <div className="retornables-bonuses-redemption__controls">
            <label>
              <span>Cantidad de bonificaciones</span>
              <input
                type="number"
                min="1"
                max={redemptionDistributor?.bonusesAvailable || 1}
                step="1"
                value={redemptionCount}
                onChange={event => setRedemptionCount(event.target.value)}
              />
            </label>
            <label>
              <span>Bodega de salida</span>
              <CustomCombobox forceDropup={false}
                options={warehouseOptions}
                value={warehouseId}
                onChange={setWarehouseId}
                placeholder="Seleccionar bodega"
                filterable
                size="sm"
              />
            </label>
          </div>
          <p className="retornables-bonuses-redemption__summary">
            Se entregarán{' '}
            {rewardItems
              .filter(item => item.productId)
              .map(item => `${Math.max(0, Number(redemptionCount) || 0) * (Number(item.quantity) || 0)} × ${productOptions.find(option => option.value === item.productId)?.label || 'producto'}`)
              .join(' + ') || 'los productos configurados'}.
            {' '}Se descontarán {Math.max(0, Number(redemptionCount) || 0) * (Number(thresholdUnits) || 100)} unidades del saldo.
          </p>
          {!productOptions.length && <p className="retornables-bonuses-error">No hay productos activos para entregar.</p>}
          {!warehouseOptions.length && <p className="retornables-bonuses-error">No hay bodegas activas asignadas a esta sucursal.</p>}
        </div>
      </Modal>
    </PageTemplate>
  );
}
