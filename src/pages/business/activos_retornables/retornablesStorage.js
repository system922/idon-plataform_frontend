export const RETORNABLES_CATALOG_KEY = 'idon_retornables_catalog';
export const RETORNABLES_ACCOUNTS_KEY = 'idon_retornables_accounts';
export const WATER_POS_PRODUCT_KEY = 'idon_water_pos_default_product';

const readStorage = (key, fallback) => {
  try {
    const value = JSON.parse(localStorage.getItem(key) || 'null');
    return Array.isArray(value) ? value : fallback;
  } catch {
    return fallback;
  }
};

export const loadRetornablesCatalog = () =>
  readStorage(RETORNABLES_CATALOG_KEY, []);

export const saveRetornablesCatalog = catalog => {
  localStorage.setItem(RETORNABLES_CATALOG_KEY, JSON.stringify(catalog));
};

export const loadRetornablesAccounts = fallback => {
  const stored = readStorage(RETORNABLES_ACCOUNTS_KEY, null);
  return stored || fallback;
};

export const saveRetornablesAccounts = accounts => {
  localStorage.setItem(RETORNABLES_ACCOUNTS_KEY, JSON.stringify(accounts));
};

export const loadWaterPosDefaultProduct = () => {
  try {
    return JSON.parse(localStorage.getItem(WATER_POS_PRODUCT_KEY) || 'null');
  } catch {
    return null;
  }
};

export const saveWaterPosDefaultProduct = product => {
  localStorage.setItem(WATER_POS_PRODUCT_KEY, JSON.stringify(product));
};

export const clearWaterPosDefaultProduct = () => {
  localStorage.removeItem(WATER_POS_PRODUCT_KEY);
};

export const getStoredClientBalance = customerId => {
  const accounts = loadRetornablesAccounts([]);
  const account = accounts.find(item =>
    String(item.id) === String(customerId)
  );
  return account ? Number(account.quantity) || 0 : null;
};

export const updateStoredClientBalance = ({
  customerId,
  customerName,
  document,
  containerName,
  quantityDelta,
  guaranteeDelta
}) => {
  const accounts = loadRetornablesAccounts([]);
  const existingIndex = accounts.findIndex(item =>
    String(item.id) === String(customerId)
  );

  if (existingIndex >= 0) {
    const existing = accounts[existingIndex];
    accounts[existingIndex] = {
      ...existing,
      quantity: Math.max(0, Number(existing.quantity || 0) + quantityDelta),
      guarantee: Math.max(
        0,
        Number(existing.guarantee || 0) + guaranteeDelta
      ),
      updatedAt: new Date().toLocaleDateString('es-EC')
    };
  } else {
    accounts.push({
      id: customerId,
      customer: customerName,
      document,
      container: containerName,
      quantity: Math.max(0, quantityDelta),
      guarantee: Math.max(0, guaranteeDelta),
      updatedAt: new Date().toLocaleDateString('es-EC')
    });
  }

  saveRetornablesAccounts(accounts);
  return accounts;
};
