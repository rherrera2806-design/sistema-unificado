const express = require('express');
const router = express.Router();
const { pool, query } = require('../config/database');
const { requireAnyPerm } = require('../middleware/permisos');

// Dashboard historico estilo Power BI: TODOS los indicadores con las 4
// unidades fundamentales (unidades, kilos, m2, ml).
// Permiso PROPIO del modulo ('historico', creado automaticamente en el arbol
// de permisos de usuarios). 'prod_reportes' se acepta tambien por compatibilidad
// con los usuarios que ya tenian acceso a reportes.
const canView = requireAnyPerm('historico', 'prod_reportes');

const M2_UNIDAD = '(o.ancho * o.alto / 1000000.0)';
const KG_UNIDAD = '(o.kilos / NULLIF(o.cantidad, 0))';
const ML_UNIDAD = '(2.0 * (o.ancho + o.alto) / 1000.0)';
const validarFechas = (s) => (typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s)) ? s : null;

// Base comun: cada PARTE DE ENTREGA de producto terminado a bodega (es la base
// del reporte KPI Fabricado) con su orden, cliente, vendedor, familia/grupo del
// catalogo y tipo de entrega. Las 4 unidades se calculan por pieza de la orden.
const BASE_SQL = `
    WITH base AS (
        SELECT t.fecha AS fecha, t.cantidad AS unidades,
               ${M2_UNIDAD} * t.cantidad AS m2,
               ${KG_UNIDAD} * t.cantidad AS kilos,
               ${ML_UNIDAD} * t.cantidad AS ml,
               sp.precio_unitario * t.cantidad AS valor,
               COALESCE(NULLIF(TRIM(o.vendedor), ''), ped.vendedor, '') AS vendedor,
               COALESCE(NULLIF(TRIM(o.cliente), ''), ped.cliente, '') AS cliente,
               COALESCE(pc.familia, 'Sin familia') AS familia,
               COALESCE(fp.nombre_familia, 'Sin familia') AS familia_padre,
               COALESCE(pc.grupo, 'Sin grupo') AS grupo,
               -- Tipo de entrega REAL: primero la ruta del pedido (Despacho/Retira
               -- del Access) - el tipo_entrega de la orden muchas veces quedo con
               -- el default 'Despacho' y tapaba los pedidos de RETIRA.
               COALESCE(NULLIF(TRIM(ped.ruta), ''), NULLIF(TRIM(o.tipo_entrega), ''), 'Sin dato') AS entrega
        FROM producto_terminado_hist t
        LEFT JOIN LATERAL (
            SELECT o2.* FROM produccion_ordenes o2
            WHERE o2.enlace_access = t.enlace AND o2.es_historico = TRUE
            ORDER BY o2.id LIMIT 1
        ) o ON TRUE
        LEFT JOIN pedidos ped ON ped.numero_pedido = o.pedido_sap_id
        LEFT JOIN LATERAL (
            SELECT pc2.familia, pc2.grupo FROM produccion_codigos pc2
            WHERE pc2.codigo = o.codigo_producto LIMIT 1
        ) pc ON TRUE
        LEFT JOIN LATERAL (
            SELECT sp2.precio_unitario FROM sap_precios sp2
            WHERE sp2.pedido_sap_id = o.pedido_sap_id AND sp2.item_numero = o.item_numero
            LIMIT 1
        ) sp ON TRUE
        LEFT JOIN LATERAL (
            SELECT f2.nombre_familia FROM familia_subfamilias fs2
            JOIN familias_producto f2 ON f2.id = fs2.familia_id
            WHERE LOWER(TRIM(fs2.nombre)) = LOWER(TRIM(pc.familia)) LIMIT 1
        ) fp ON TRUE
        WHERE ($1::date IS NULL OR t.fecha >= $1) AND ($2::date IS NULL OR t.fecha <= $2)
    )`;

// ===== Datos agregados del dashboard =====
// Una fila por (mes, grupo, familia, vendedor, entrega, cliente): el frontend
// arma KPIs, grafico apilado, tabla de familias, vendedores, entregas y pie.
router.get('/api/historico/dashboard', canView, async (req, res, next) => {
    try {
        const desde = validarFechas(req.query.desde);
        const hasta = validarFechas(req.query.hasta);
        // Solo FECHAS: los filtros de texto (cliente/familia/grupo/vendedor/entrega)
        // ya no se aplican aqui porque cada pestana del Power BI tiene SUS PROPIOS
        // filtros y comparten los datos; el frontend filtra por 'contiene' sobre las
        // filas agregadas (mismo resultado: la agregacion es por esas mismas dims).
        const params = [desde, hasta];
        // Conexion DEDICADA con work_mem amplio: la consulta mueve ~200k entregas
        // contra ~188k ordenes y sin memoria Postgres hace spilling a disco
        // (ese era el cuello de botella de la carga). Se hacen 2 queries (antes 3):
        // el conteo de dias del mes viaja dentro de cada fila (dias_mes).
        const client = await pool.connect();
        try {
            await client.query('BEGIN');
            await client.query("SET LOCAL work_mem = '128MB'");
            const r = await client.query(`${BASE_SQL}, dias AS (
                SELECT TO_CHAR(fecha, 'YYYY-MM') AS mes, COUNT(DISTINCT fecha) AS dias
                FROM base GROUP BY 1
            )
            SELECT b.*, d.dias AS dias_mes FROM (
                SELECT TO_CHAR(fecha, 'YYYY-MM') AS mes, grupo, familia, familia_padre, vendedor, entrega, cliente,
                       SUM(unidades)::int AS unidades,
                       ROUND(SUM(kilos)::numeric, 2) AS kilos,
                       ROUND(SUM(m2)::numeric, 2) AS m2,
                       ROUND(SUM(ml)::numeric, 2) AS ml,
                       ROUND(SUM(valor)::numeric, 0) AS valor
                FROM base
                GROUP BY 1, 2, 3, 4, 5, 6, 7
            ) b JOIN dias d ON d.mes = b.mes`, params);
            // CONSUMO DE MATERIA PRIMA (receta BOM): cada entrega se descompone en
            // las MP de la receta de su codigo. kilos_mp = m2 * espesor_mp * cantidad
            // receta * 2.5 (la suma por MP = los kilos totales del producto).
            const mpRows = await client.query(`
                WITH base AS (
                    SELECT t.fecha AS fecha, t.cantidad AS unidades,
                           (o.ancho * o.alto / 1000000.0) * t.cantidad AS m2,
                           (2.0 * (o.ancho + o.alto) / 1000.0) * t.cantidad AS ml,
                           COALESCE(NULLIF(TRIM(o.vendedor), ''), ped.vendedor, '') AS vendedor,
                           COALESCE(NULLIF(TRIM(o.cliente), ''), ped.cliente, '') AS cliente,
                           COALESCE(pc.familia, 'Sin familia') AS familia,
                           COALESCE(fp.nombre_familia, 'Sin familia') AS familia_padre,
                           COALESCE(pc.grupo, 'Sin grupo') AS grupo,
                           COALESCE(NULLIF(TRIM(ped.ruta), ''), NULLIF(TRIM(o.tipo_entrega), ''), 'Sin dato') AS entrega,
                           o.codigo_producto AS codigo_producto
                    FROM producto_terminado_hist t
                    JOIN produccion_ordenes o ON o.enlace_access = t.enlace AND o.es_historico = TRUE
                    LEFT JOIN pedidos ped ON ped.numero_pedido = o.pedido_sap_id
                    LEFT JOIN LATERAL (
                        SELECT pc2.familia, pc2.grupo FROM produccion_codigos pc2
                        WHERE pc2.codigo = o.codigo_producto LIMIT 1
                    ) pc ON TRUE
                    LEFT JOIN LATERAL (
                        SELECT f2.nombre_familia FROM familia_subfamilias fs2
                        JOIN familias_producto f2 ON f2.id = fs2.familia_id
                        WHERE LOWER(TRIM(fs2.nombre)) = LOWER(TRIM(pc.familia)) LIMIT 1
                    ) fp ON TRUE
                    WHERE ($1::date IS NULL OR t.fecha >= $1) AND ($2::date IS NULL OR t.fecha <= $2)
                )
                SELECT TO_CHAR(fecha, 'YYYY-MM') AS mes, mp.codigo_mp AS mp, mp.nombre AS mp_nombre,
                       mp.espesor_mm AS espesor,
                       b.cliente, b.vendedor, b.entrega, b.familia, b.familia_padre, b.grupo,
                       SUM(b.unidades)::int AS unidades,
                       ROUND(SUM(b.m2)::numeric, 2) AS m2,
                       ROUND(SUM(b.m2 * mp.espesor_mm * COALESCE(rb.cantidad, 1) * 2.5)::numeric, 2) AS kilos,
                       ROUND(SUM(b.ml)::numeric, 2) AS ml
                FROM base b
                JOIN recetas_bom rb ON LOWER(TRIM(rb.codigo_sap_padre)) = LOWER(TRIM(b.codigo_producto))
                JOIN materias_primas mp ON mp.id = rb.materia_prima_id
                GROUP BY 1, 2, 3, 4, 5, 6, 7, 8, 9, 10`, params);
            await client.query('COMMIT');
            // Colores de los grupos: los DEFINIDOS en Configuracion > Grupos
            // (produccion_capacidad_grupo.color) para que el dashboard use exactamente
            // los mismos colores que el resto del sistema.
            const colRes = await query('SELECT grupo, color FROM produccion_capacidad_grupo');
            const colores = {};
            for (const g of colRes.rows) if (g.color) colores[g.grupo] = g.color;
            // por_mp viaja COMPRIMIDO por diccionario: con las dims para filtrar por
            // pestana son 41k filas = 11.8MB crudos; como indices + diccionarios ~2MB.
            // El frontend lo expande una sola vez al cargar (_mpDeco).
            const strCols = ['mes', 'mp', 'mp_nombre', 'cliente', 'vendedor', 'entrega', 'familia', 'familia_padre', 'grupo'];
            const dict = {}; const maps = {};
            for (const c of strCols) { dict[c] = []; maps[c] = new Map(); }
            const mpCod = mpRows.rows.map(r => {
                const arr = [];
                for (const c of strCols) {
                    const v = String(r[c] == null ? '' : r[c]);
                    let i = maps[c].get(v);
                    if (i === undefined) { i = dict[c].length; dict[c].push(v); maps[c].set(v, i); }
                    arr.push(i);
                }
                arr.push(Number(r.espesor || 0), Number(r.unidades || 0), Number(r.m2 || 0), Number(r.kilos || 0), Number(r.ml || 0));
                return arr;
            });
            res.json({ filas: r.rows, por_mp: { dict, strCols, rows: mpCod }, colores });
        } catch (e) {
            await client.query('ROLLBACK').catch(() => {});
            throw e;
        } finally {
            client.release();
        }
    } catch (e) { next(e); }
});

// ===== Listas para los filtros del dashboard =====
// Devuelve cada valor con su conteo: el frontend unifica los que solo difieren
// en mayusculas/espacios y muestra la variante mas frecuente como etiqueta
// ("CARLA ZUÑIGA" y "Carla Zuñiga" son la misma persona).
router.get('/api/historico/filtros', canView, async (req, res, next) => {
    try {
        const r = await query(`${BASE_SQL}
            SELECT 'cliente' AS campo, cliente AS valor, COUNT(*) AS n FROM base GROUP BY cliente
            UNION ALL SELECT 'familia', familia_padre, COUNT(*) FROM base GROUP BY familia_padre
            UNION ALL SELECT 'subfamilia', familia, COUNT(*) FROM base GROUP BY familia
            UNION ALL SELECT 'grupo', grupo, COUNT(*) FROM base GROUP BY grupo
            UNION ALL SELECT 'vendedor', vendedor, COUNT(*) FROM base GROUP BY vendedor
            UNION ALL SELECT 'entrega', entrega, COUNT(*) FROM base GROUP BY entrega`, [null, null]);
        res.json({ items: r.rows });
    } catch (e) { next(e); }
});

// ===== Reposiciones internas (mermas) con VALORIZACION =====
// Cada merma se valoriza con el precio de venta SAP (sap_precios, cargado con
// el boton 'Precios SAP' de Produccion) cruzando pedido + item: valor =
// precio_unitario * cantidad_mermada. Donde no hay precio, valor NULL (no
// contamina los totales).
router.get('/api/historico/reposiciones', canView, async (req, res, next) => {
    try {
        const desde = validarFechas(req.query.desde);
        const hasta = validarFechas(req.query.hasta);
        const filtros = [];
        const params = [desde, hasta];
        const addLike = (campo, valor) => {
            if (valor && String(valor).trim()) {
                params.push('%' + String(valor).trim() + '%');
                filtros.push(`CAST(${campo} AS TEXT) ILIKE $${params.length}`);
            }
        };
        addLike('cliente', req.query.cliente);
        addLike('causa', req.query.causa);
        addLike('subcausa', req.query.subcausa);
        addLike('estacion', req.query.estacion);
        addLike('responsable_area', req.query.responsable);
        const where = filtros.length ? ' WHERE ' + filtros.join(' AND ') : '';
        const client = await pool.connect();
        try {
            await client.query('BEGIN');
            await client.query("SET LOCAL work_mem = '128MB'");
            // Detalle completo de mermas (el frontend agrega y filtra en vivo)
            const det = await client.query(`
                WITH mbase AS (
                    SELECT m.id, m.created_at::date AS fecha, m.causa, COALESCE(m.subcausa, '') AS subcausa,
                           COALESCE(m.area_texto, '') AS area_texto,
                           COALESCE(m.responsable_area, '') AS responsable_area,
                           COALESCE(m.responsable_nombre, '') AS responsable_nombre,
                           m.cantidad, m.m2_mermados, COALESCE(m.observacion, '') AS observacion,
                           ROUND((o.kilos / NULLIF(o.cantidad, 0)) * m.cantidad, 1) AS kilos_merma,
                           ROUND((2.0 * (o.ancho + o.alto) / 1000.0) * m.cantidad, 1) AS ml_merma,
                           o.pedido_sap_id, o.item_numero, o.codigo_producto, o.descripcion,
                           COALESCE(NULLIF(TRIM(o.cliente), ''), ped.cliente, '') AS cliente,
                           COALESCE(NULLIF(TRIM(o.vendedor), ''), ped.vendedor, '') AS vendedor,
                           COALESCE(pc.familia, 'Sin familia') AS familia,
                           COALESCE(fp.nombre_familia, 'Sin familia') AS familia_padre,
                           COALESCE(pc.grupo, 'Sin grupo') AS grupo,
                           COALESCE(NULLIF(TRIM(ped.ruta), ''), NULLIF(TRIM(o.tipo_entrega), ''), 'Sin dato') AS entrega,
                           COALESCE(e.nombre_estacion, m.area_texto, '') AS estacion,
                           sp.precio_unitario,
                           CASE WHEN sp.precio_unitario IS NOT NULL
                                THEN ROUND(sp.precio_unitario * m.cantidad, 0) END AS valor
                    FROM mermas m
                    JOIN produccion_ordenes o ON o.id = m.orden_produccion_id
                    LEFT JOIN pedidos ped ON ped.numero_pedido = o.pedido_sap_id
                    LEFT JOIN estaciones_maestras e ON e.id = m.estacion_id
                    LEFT JOIN produccion_codigos pc ON LOWER(TRIM(pc.codigo)) = LOWER(TRIM(o.codigo_producto))
                    LEFT JOIN LATERAL (
                        SELECT f2.nombre_familia FROM familia_subfamilias fs2
                        JOIN familias_producto f2 ON f2.id = fs2.familia_id
                        WHERE LOWER(TRIM(fs2.nombre)) = LOWER(TRIM(pc.familia)) LIMIT 1
                    ) fp ON TRUE
                    LEFT JOIN LATERAL (
                        SELECT sp2.precio_unitario FROM sap_precios sp2
                        WHERE sp2.pedido_sap_id = o.pedido_sap_id AND sp2.item_numero = o.item_numero
                        LIMIT 1
                    ) sp ON TRUE
                    WHERE ($1::date IS NULL OR m.created_at::date >= $1) AND ($2::date IS NULL OR m.created_at::date <= $2)
                )
                SELECT id, TO_CHAR(fecha, 'YYYY-MM-DD') AS fecha, pedido_sap_id, item_numero,
                       codigo_producto, descripcion, cliente, vendedor, familia, familia_padre, grupo, entrega, causa, subcausa, area_texto, estacion,
                       responsable_area, responsable_nombre,
                       cantidad, m2_mermados, kilos_merma, ml_merma, precio_unitario, valor,
                       (pedido_sap_id || '''' || item_numero) AS enlace
                FROM mbase${where}
                ORDER BY fecha DESC, id DESC`, params);
            // Kg FABRICADOS del periodo (partes de entrega a bodega, misma base
            // del KPI Fabricado) para el % de merma sobre lo producido
            const fab = await client.query(`
                SELECT ROUND(SUM((o.kilos / NULLIF(o.cantidad, 0)) * t.cantidad)::numeric, 0) AS kilos
                FROM producto_terminado_hist t
                JOIN produccion_ordenes o ON o.enlace_access = t.enlace AND o.es_historico = TRUE
                LEFT JOIN pedidos ped ON ped.numero_pedido = o.pedido_sap_id
                LEFT JOIN produccion_codigos pc ON LOWER(TRIM(pc.codigo)) = LOWER(TRIM(o.codigo_producto))
                WHERE ($1::date IS NULL OR t.fecha >= $1) AND ($2::date IS NULL OR t.fecha <= $2)
                  AND ($3::text IS NULL OR LOWER(TRIM(COALESCE(NULLIF(TRIM(o.cliente), ''), ped.cliente, ''))) LIKE LOWER($3))`,
                [desde, hasta, req.query.cliente && String(req.query.cliente).trim() ? '%' + String(req.query.cliente).trim() + '%' : null]);
            await client.query('COMMIT');
            res.json({ detalle: det.rows, kg_fabricados: Number(fab.rows[0].kilos || 0) });
        } catch (e) {
            await client.query('ROLLBACK').catch(() => {});
            throw e;
        } finally {
            client.release();
        }
    } catch (e) { next(e); }
});

// ===== KPI PEDIDOS INGRESADOS (por FIngreso de SAP) =====
// Cada OV se cuenta por su fecha de ingreso (fecha_ingreso_sap = FIngreso de
// SAP) con las 4 unidades + VALORIZADO con el precio SAP (pedido+item), y el
// entregado a bodega para el % de cumplimiento.
router.get('/api/historico/pedidos-ingresados', canView, async (req, res, next) => {
    try {
        const desde = validarFechas(req.query.desde);
        const hasta = validarFechas(req.query.hasta);
        const client = await pool.connect();
        try {
            await client.query('BEGIN');
            await client.query("SET LOCAL work_mem = '128MB'");
            const r = await client.query(`
                WITH base AS (
                    SELECT TO_CHAR(COALESCE(o.fecha_ingreso_sap, o.created_at), 'YYYY-MM') AS mes,
                           TO_CHAR(COALESCE(o.fecha_ingreso_sap, o.created_at), 'YYYY-MM-DD') AS dia,
                           COALESCE(o.fecha_ingreso_sap, o.created_at)::date AS fecha,
                           o.pedido_sap_id AS pedido,
                           COALESCE(pc.grupo, 'Sin grupo') AS grupo,
                           COALESCE(pc.familia, 'Sin familia') AS familia,
                           COALESCE(fp.nombre_familia, 'Sin familia') AS familia_padre,
                           COALESCE(NULLIF(TRIM(o.vendedor), ''), ped.vendedor, '') AS vendedor,
                           COALESCE(NULLIF(TRIM(o.tipo_venta), ''), NULLIF(TRIM(ped.tipo_orden), ''), 'Normal') AS tipo,
                           COALESCE(NULLIF(TRIM(o.cliente), ''), ped.cliente, '') AS cliente,
                           COALESCE(o.cantidad, 0) AS unidades,
                           COALESCE(o.kilos, 0) AS kilos,
                           COALESCE(o.metros_cuadrados, (o.ancho * o.alto / 1000000.0) * o.cantidad) AS m2,
                           (2.0 * (o.ancho + o.alto) / 1000.0) * COALESCE(o.cantidad, 0) AS ml,
                           sp.precio_unitario,
                           COALESCE(ent.ent_un, 0) AS ent_un,
                           COALESCE(ent.ent_kg, 0) AS ent_kg
                    FROM produccion_ordenes o
                    LEFT JOIN pedidos ped ON ped.numero_pedido = o.pedido_sap_id
                    LEFT JOIN produccion_codigos pc ON LOWER(TRIM(pc.codigo)) = LOWER(TRIM(o.codigo_producto))
                    LEFT JOIN LATERAL (
                        SELECT f2.nombre_familia FROM familia_subfamilias fs2
                        JOIN familias_producto f2 ON f2.id = fs2.familia_id
                        WHERE LOWER(TRIM(fs2.nombre)) = LOWER(TRIM(pc.familia)) LIMIT 1
                    ) fp ON TRUE
                    LEFT JOIN LATERAL (
                        SELECT sp2.precio_unitario FROM sap_precios sp2
                        WHERE sp2.pedido_sap_id = o.pedido_sap_id AND sp2.item_numero = o.item_numero
                        LIMIT 1
                    ) sp ON TRUE
                    LEFT JOIN LATERAL (
                        SELECT SUM(t.cantidad) AS ent_un,
                               SUM((o.kilos / NULLIF(o.cantidad, 0)) * t.cantidad) AS ent_kg
                        FROM producto_terminado_hist t WHERE t.enlace = o.enlace_access
                    ) ent ON TRUE
                    WHERE ($1::date IS NULL OR COALESCE(o.fecha_ingreso_sap, o.created_at)::date >= $1)
                      AND ($2::date IS NULL OR COALESCE(o.fecha_ingreso_sap, o.created_at)::date <= $2)
                      -- Las filas de DESPIECE (es_compuesto) son la MP interna de
                      -- un pedido ya contado como producto: NO son ventas y las
                      -- contaban dos veces (el vidrio del pedido + su MP)
                      AND COALESCE(o.es_compuesto, FALSE) = FALSE
                )
                SELECT mes, dia, pedido, grupo, vendedor, tipo, cliente, familia, familia_padre,
                       SUM(unidades)::int AS unidades,
                       ROUND(SUM(kilos)::numeric, 1) AS kilos,
                       ROUND(SUM(m2)::numeric, 1) AS m2,
                       ROUND(SUM(ml)::numeric, 1) AS ml,
                       ROUND(SUM(precio_unitario * unidades)::numeric, 0) AS valor,
                       SUM(ent_un)::int AS ent_un,
                       ROUND(SUM(ent_kg)::numeric, 1) AS ent_kg
                FROM base GROUP BY 1, 2, 3, 4, 5, 6, 7, 8, 9`, [desde, hasta]);
            const dias = await client.query(`
                SELECT TO_CHAR(COALESCE(fecha_ingreso_sap, created_at), 'YYYY-MM') AS mes,
                       COUNT(DISTINCT COALESCE(fecha_ingreso_sap, created_at)::date) AS dias
                FROM produccion_ordenes
                WHERE ($1::date IS NULL OR COALESCE(fecha_ingreso_sap, created_at)::date >= $1)
                  AND ($2::date IS NULL OR COALESCE(fecha_ingreso_sap, created_at)::date <= $2)
                  AND COALESCE(es_compuesto, FALSE) = FALSE
                GROUP BY 1 ORDER BY 1`, [desde, hasta]);
            await client.query('COMMIT');
            res.json({ filas: r.rows, dias_por_mes: dias.rows });
        } catch (e) {
            await client.query('ROLLBACK').catch(() => {});
            throw e;
        } finally {
            client.release();
        }
    } catch (e) { next(e); }
});

// ===== RECLAMOS Y DEVOLUCIONES (valorizados) =====
// Cada reclamo trae sus items con las 4 unidades ya calculadas (kg, m2, ancho,
// alto, cantidad) y su costo_total: el frontend arma KPIs, graficos y tablas.
router.get('/api/historico/reclamos', canView, async (req, res, next) => {
    try {
        const desde = validarFechas(req.query.desde);
        const hasta = validarFechas(req.query.hasta);
        const r = await query(`
            SELECT r.numero_reclamo,
                   TO_CHAR(r.fecha_ingreso, 'YYYY-MM') AS mes,
                   TO_CHAR(r.fecha_ingreso, 'YYYY-MM-DD') AS fecha,
                   r.cliente, r.numero_orden, r.motivo, r.estado,
                   r.responsable_falla, r.area_involucrada, r.resolucion, r.costo_total, r.items,
                   COALESCE(NULLIF(TRIM(o.vendedor), ''), ped.vendedor, '') AS vendedor,
                   COALESCE(pc.familia, 'Sin familia') AS familia,
                   COALESCE(fp.nombre_familia, 'Sin familia') AS familia_padre,
                   CASE WHEN r.fecha_fin IS NOT NULL
                        THEN ROUND(EXTRACT(EPOCH FROM (r.fecha_fin - r.fecha_ingreso)) / 86400.0, 2) END AS dias_cierre,
                   -- VALORIZACION: SIEMPRE desde el Excel de precios SAP importado
                   -- (sap_precios: pedido + item + valor unitario) x cantidad del item.
                   -- Soporta OV multiple (ej '112371-11795'): busca cada numero.
                   (SELECT COALESCE(SUM(sp.precio_unitario * COALESCE(NULLIF(it->>'cantidad','')::numeric, 1)), 0)
                    FROM jsonb_array_elements(COALESCE(r.items, '[]'::jsonb)) it
                    JOIN sap_precios sp ON sp.pedido_sap_id = ANY(string_to_array(regexp_replace(r.numero_orden, '[^0-9]+', ',', 'g'), ','))
                        AND sp.item_numero = COALESCE(NULLIF(it->>'item','')::int, 1)
                   ) AS valor,
                   (SELECT COUNT(*)
                    FROM jsonb_array_elements(COALESCE(r.items, '[]'::jsonb)) it
                    WHERE EXISTS (SELECT 1 FROM sap_precios sp2 WHERE sp2.pedido_sap_id = ANY(string_to_array(regexp_replace(r.numero_orden, '[^0-9]+', ',', 'g'), ','))
                        AND sp2.item_numero = COALESCE(NULLIF(it->>'item','')::int, 1))
                   ) AS items_con_precio,
                   (SELECT COUNT(*) FROM jsonb_array_elements(COALESCE(r.items, '[]'::jsonb)) it) AS items_total,
                   (SELECT string_agg(DISTINCT NULLIF(TRIM(it->>'item'), ''), ', ')
                    FROM jsonb_array_elements(COALESCE(r.items, '[]'::jsonb)) it) AS items_txt
            FROM reclamos_devoluciones r
            LEFT JOIN LATERAL (
                SELECT o2.vendedor FROM produccion_ordenes o2
                WHERE o2.pedido_sap_id = r.numero_orden AND COALESCE(NULLIF(TRIM(o2.vendedor), ''), '') <> ''
                LIMIT 1
            ) o ON TRUE
            LEFT JOIN pedidos ped ON ped.numero_pedido = r.numero_orden
            LEFT JOIN LATERAL (
                SELECT pc2.familia FROM produccion_ordenes o3
                JOIN produccion_codigos pc2 ON LOWER(TRIM(pc2.codigo)) = LOWER(TRIM(o3.codigo_producto))
                WHERE o3.pedido_sap_id = ANY(string_to_array(regexp_replace(r.numero_orden, '[^0-9]+', ',', 'g'), ','))
                LIMIT 1
            ) pc ON TRUE
            LEFT JOIN LATERAL (
                SELECT f2.nombre_familia FROM familia_subfamilias fs2
                JOIN familias_producto f2 ON f2.id = fs2.familia_id
                WHERE LOWER(TRIM(fs2.nombre)) = LOWER(TRIM(pc.familia)) LIMIT 1
            ) fp ON TRUE
            WHERE ($1::date IS NULL OR r.fecha_ingreso::date >= $1)
              AND ($2::date IS NULL OR r.fecha_ingreso::date <= $2)
            ORDER BY r.fecha_ingreso DESC`, [desde, hasta]);
        res.json({ detalle: r.rows });
    } catch (e) { next(e); }
});

module.exports = router;
