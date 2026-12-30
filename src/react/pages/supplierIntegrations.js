// Supplier price sources (ui-providers#14). Kept free of React/asset imports so it is unit-testable.
// A new source is just another item here with category 'supplier' (plus its API source key).

export const SUPPLIER_CATEGORY = 'supplier';

export const SUPPLIER_INTEGRATION_LIST = [
  {
    key: 'supplier-whatsapp',
    label: 'WhatsApp',
    category: SUPPLIER_CATEGORY,
    supplierSource: 'whatsapp',
    requiresWhatsappNumber: true,
    accent: '#25D366',
    icon: 'message-circle',
  },
  {
    key: 'supplier-comprasparaguai',
    label: 'Compras Paraguai',
    category: SUPPLIER_CATEGORY,
    supplierSource: 'comprasparaguai',
    requiresWhatsappNumber: false,
    accent: '#16A34A',
    icon: 'shopping-cart',
  },
];

/** Without a category the hub keeps listing only the company integrations (supplier ones never leak into it). */
export const filterIntegrationsByCategory = (list, category) =>
  (list || []).filter(item =>
    category ? item.category === category : item.category !== SUPPLIER_CATEGORY,
  );

export const parseSupplierRouteParams = params => {
  const category = String(params?.category || '').trim().toLowerCase();
  const peopleId = String(params?.peopleId || '').replace(/\D+/g, '');

  return {
    category: category || null,
    peopleId: peopleId || null,
    peopleName: String(params?.peopleName || '').trim(),
    isSupplierMode: category === SUPPLIER_CATEGORY && Boolean(peopleId),
  };
};

/** Merges the API status ({sources:[{key, connected, whatsapp_number}]}) into the supplier catalog cards. */
export const mergeSupplierStatus = (items, response) => {
  const bySource = new Map(((response && response.sources) || []).map(entry => [entry.key, entry]));

  return items.map(item => {
    const entry = bySource.get(item.supplierSource);

    return {
      ...item,
      connected: Boolean(entry?.connected),
      whatsappNumber: entry?.whatsapp_number || '',
    };
  });
};

export const buildSupplierRequest = ({item, enabled, providerId, supplierId, whatsappNumber}) => ({
  path: `/integrations/supplier-automation/${item.supplierSource}/${enabled ? 'activate' : 'deactivate'}`,
  body: {
    provider_id: providerId,
    supplier_id: Number(supplierId),
    ...(enabled && item.requiresWhatsappNumber ? {whatsapp_number: String(whatsappNumber || '').trim()} : {}),
  },
});

export const isValidWhatsappNumber = value => {
  const digits = String(value || '').replace(/\D+/g, '');
  return digits.length >= 10 && digits.length <= 15;
};
