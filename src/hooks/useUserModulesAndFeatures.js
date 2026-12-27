import { useEffect, useState, useCallback } from 'react';
import { api, getBusinessContext } from '../config/api';

/**
 * 🪝 Hook: useUserModulesAndFeatures (MEJORADO)
 * 
 * Obtiene los módulos y features activos para el usuario actual
 * Con múltiples fallbacks y mejor manejo de errores
 * 
 * Returns:
 * - modules: Array de códigos de módulos ['sales', 'orders', ...]
 * - features: Array de códigos de features ['electronic_invoice', ...]
 * - loading: Boolean - mientras carga
 * - error: String - si hay error
 * - refresh: Function - para refrescar los datos
 */
export function useUserModulesAndFeatures(businessId) {
  const [modules, setModules] = useState([]);
  const [features, setFeatures] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchModulesAndFeatures = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const actualBusinessId = businessId || getBusinessContext().businessId;

      if (!actualBusinessId) {
        setModules([]);
        setFeatures([]);
        setLoading(false);
        return;
      }

      const response = await api.get(
        `/business/${encodeURIComponent(actualBusinessId)}/modules-and-features`,
        { headers: { 'Cache-Control': 'no-cache' } }
      );
      const data = response.data;

      // 📥 Normalizar datos (puede venir en diferentes formatos)
      let moduleCodes = data.module_codes || data.modules || [];
      let featureCodes = data.feature_codes || data.features || [];

      // Si vienen como objetos, extraer códigos
      if (Array.isArray(moduleCodes) && moduleCodes.length > 0 && typeof moduleCodes[0] === 'object') {
        moduleCodes = moduleCodes.map(m => m.code || m.id);
      }
      if (Array.isArray(featureCodes) && featureCodes.length > 0 && typeof featureCodes[0] === 'object') {
        featureCodes = featureCodes.map(f => f.code || f.id);
      }

      // ✅ Guardar en localStorage
      localStorage.setItem('activeModules', JSON.stringify(moduleCodes || []));
      localStorage.setItem('activeFeatures', JSON.stringify(featureCodes || []));

      setModules(moduleCodes || []);
      setFeatures(featureCodes || []);


    } catch (err) {
      setError(err.message);
      setModules([]);
      setFeatures([]);

    } finally {
      setLoading(false);
    }
  }, [businessId]);

  useEffect(() => {
    fetchModulesAndFeatures();
  }, [businessId, fetchModulesAndFeatures]);

  return {
    modules,
    features,
    loading,
    error,
    refresh: fetchModulesAndFeatures
  };
}
