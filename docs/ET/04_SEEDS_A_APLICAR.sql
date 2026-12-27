-- ET - Fase C: propuesta de fragmentos para provision_business_tenant.sql.
-- NO EJECUTAR directamente ni como migración.
-- No se modificó el provisioner. Resolver primero las decisiones en
-- docs/ET/04_PROPUESTA_SEEDS.md, sección 7.

-- UBICACIÓN PROPUESTA: bloque DATOS INICIALES, después del seed de
-- business_profile y antes de tenant_provisioning_manifest.

-- SETTINGS: las columnas reales son key y value; data_type/category no se
-- inventan. ON CONFLICT preserva cualquier configuración previa.
EXECUTE format('
  INSERT INTO %I.settings (key, value)
  VALUES
    (''business_currency'', ''USD''),
    (''business_timezone'', ''America/Guayaquil''),
    (''business_locale'', ''es-EC''),
    (''tax_rate_default'', ''15'')
  ON CONFLICT (key) DO NOTHING',
  p_schema_name);

-- ROLES: insertar en este mismo bloque, después de que existan las tablas
-- tenant y antes del manifiesto. El JSON propuesto usa IDs UUID de módulo y
-- feature, como requiere businessStatus.js. Solo incluye módulos/features
-- activos para v_request.provisioned_business_id.
--
-- Advertencia: los siguientes son patrones pendientes de decisión, no
-- fragmentos listos para aplicar. El permiso existente filtra features, no
-- acciones CRUD. No hay que insertar permisos vacíos: algunos consumidores
-- interpretan [] como ausencia de restricción.

-- PATRÓN OWNER (candidato): todas las features activas contratadas.
EXECUTE format($role_seed$
  INSERT INTO %I.roles (name, description, permissions)
  SELECT $2, $3,
    COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'modulo', module_permissions.module_id,
          'features', module_permissions.feature_ids
        ) ORDER BY module_permissions.module_id
      )
      FROM (
        SELECT bm.module_id,
          COALESCE(
            jsonb_agg(f.id ORDER BY f.code) FILTER (WHERE f.id IS NOT NULL),
            '[]'::jsonb
          ) AS feature_ids
        FROM public.business_modules bm
        LEFT JOIN public.business_features bf
          ON bf.business_id = bm.business_id
         AND bf.is_active IS TRUE
        LEFT JOIN public.features f
          ON f.id = bf.feature_id
         AND f.module_id = bm.module_id
         AND f.is_active IS TRUE
         AND ($4::text[] IS NULL OR f.code = ANY($4::text[]))
         AND ($5::text[] IS NULL OR f.code <> ALL($5::text[]))
        WHERE bm.business_id = $1
          AND bm.is_active IS TRUE
        GROUP BY bm.module_id
      ) AS module_permissions
    ), '[]'::jsonb)
  WHERE EXISTS (
    SELECT 1 FROM public.business_modules bm
    WHERE bm.business_id = $1 AND bm.is_active IS TRUE
  )
  ON CONFLICT (name) DO NOTHING
$role_seed$, p_schema_name)
USING v_request.provisioned_business_id,
      'owner',
      'Acceso total al negocio',
      NULL::text[],
      NULL::text[];

-- PATRÓN ADMIN (incompleto): core.users/core.roles son los códigos de
-- gestión identificados. Añadir los códigos aprobados de billing/fiscal_config
-- al array de exclusión antes de aplicar; no se identificaron en el catálogo
-- estático y no se deben adivinar.
EXECUTE format($role_seed$
  INSERT INTO %I.roles (name, description, permissions)
  SELECT $2, $3,
    COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'modulo', module_permissions.module_id,
          'features', module_permissions.feature_ids
        ) ORDER BY module_permissions.module_id
      )
      FROM (
        SELECT bm.module_id,
          COALESCE(
            jsonb_agg(f.id ORDER BY f.code) FILTER (WHERE f.id IS NOT NULL),
            '[]'::jsonb
          ) AS feature_ids
        FROM public.business_modules bm
        LEFT JOIN public.business_features bf
          ON bf.business_id = bm.business_id
         AND bf.is_active IS TRUE
        LEFT JOIN public.features f
          ON f.id = bf.feature_id
         AND f.module_id = bm.module_id
         AND f.is_active IS TRUE
         AND ($4::text[] IS NULL OR f.code = ANY($4::text[]))
         AND ($5::text[] IS NULL OR f.code <> ALL($5::text[]))
        WHERE bm.business_id = $1
          AND bm.is_active IS TRUE
        GROUP BY bm.module_id
      ) AS module_permissions
    ), '[]'::jsonb)
  WHERE EXISTS (
    SELECT 1 FROM public.business_modules bm
    WHERE bm.business_id = $1 AND bm.is_active IS TRUE
  )
  ON CONFLICT (name) DO NOTHING
$role_seed$, p_schema_name)
USING v_request.provisioned_business_id,
      'admin',
      'Gestión operativa',
      NULL::text[],
      ARRAY['core.users', 'core.roles']::text[];

-- PATRÓN CASHIER (candidato): gate por POS. Las features solo se agregan si
-- están activas para el negocio. inventory.products y crm.customers no
-- expresan read-only; navigationService.js genera canCreate/canEdit=true.
IF ANY_MATCH(v_modules, 'pos') THEN
  EXECUTE format($role_seed$
    INSERT INTO %I.roles (name, description, permissions)
    SELECT $2, $3,
      COALESCE((
        SELECT jsonb_agg(
          jsonb_build_object(
            'modulo', module_permissions.module_id,
            'features', module_permissions.feature_ids
          ) ORDER BY module_permissions.module_id
        )
        FROM (
          SELECT bm.module_id,
            COALESCE(
              jsonb_agg(f.id ORDER BY f.code) FILTER (WHERE f.id IS NOT NULL),
              '[]'::jsonb
            ) AS feature_ids
          FROM public.business_modules bm
          LEFT JOIN public.business_features bf
            ON bf.business_id = bm.business_id
           AND bf.is_active IS TRUE
          LEFT JOIN public.features f
            ON f.id = bf.feature_id
           AND f.module_id = bm.module_id
           AND f.is_active IS TRUE
           AND ($4::text[] IS NULL OR f.code = ANY($4::text[]))
           AND ($5::text[] IS NULL OR f.code <> ALL($5::text[]))
          WHERE bm.business_id = $1
            AND bm.is_active IS TRUE
          GROUP BY bm.module_id
        ) AS module_permissions
      ), '[]'::jsonb)
    WHERE EXISTS (
      SELECT 1 FROM public.business_modules bm
      WHERE bm.business_id = $1 AND bm.is_active IS TRUE
    )
    ON CONFLICT (name) DO NOTHING
  $role_seed$, p_schema_name)
  USING v_request.provisioned_business_id,
        'cashier',
        'POS y caja',
        ARRAY['pos.sales', 'pos.cash_register', 'inventory.products', 'crm.customers']::text[],
        NULL::text[];
END IF;
