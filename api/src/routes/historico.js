const express = require('express');
const router = express.Router();
const { query } = require('../config/database');
const { requireAnyPerm } = require('../middleware/permisos');

// Dashboard historico estilo Power BI: TODOS los indicadores con las 4
// unidades fundamentales (unidades, kilos, m2, ml).
const MOD = 'prod_reportes';
const canView = requireAnyPerm(MOD);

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
               COALESCE(NULLIF(TRIM(o.vendedor), ''), ped.vendedor, '') AS vendedor,
               COALESCE(NULLIF(TRIM(o.cliente), ''), ped.cliente, '') AS cliente,
               COALESCE(pc.familia, 'Sin familia') AS familia,
               COALESCE(pc.grupo, 'Sin grupo') AS grupo,
               -- Tipo de entrega REAL: primero la ruta del pedido (Despacho/Retira
               -- del Access) - el tipo_entrega de la orden muchas veces quedo con
               -- el default 'Despacho' y tapaba los pedidos de RETIRA.
               COALESCE(NULLIF(TRIM(ped.ruta), ''), NULLIF(TRIM(o.tipo_entrega), ''), 'Sin dato') AS entrega
        FROM producto_terminado_hist t
        LEFT JOIN (SELECT enlace_access, MIN(id) AS id FROM produccion_ordenes
                   WHERE es_historico = TRUE GROUP BY 1) eo ON eo.enlace_access = t.enlace
        LEFT JOIN produccion_ordenes o ON o.id = eo.id
        LEFT JOIN pedidos ped ON ped.numero_pedido = o.pedido_sap_id
        LEFT JOIN produccion_codigos pc ON LOWER(TRIM(pc.codigo)) = LOWER(TRIM(o.codigo_producto))
        WHERE ($1::date IS NULL OR t.fecha >= $1) AND ($2::date IS NULL OR t.fecha <= $2)
    )`;

// ===== Datos agregados del dashboard =====
// Una fila por (mes, grupo, familia, vendedor, entrega, cliente): el frontend
// arma KPIs, grafico apilado, tabla de familias, vendedores, entregas y pie.
router.get('/api/historico/dashboard', canView, async (req, res, next) => {
    try {
        const desde = validarFechas(req.query.desde);
        const hasta = validarFechas(req.query.hasta);
        const filtros = [];
        const params = [desde, hasta];
        const addFiltro = (campo, valor) => {
            if (valor && String(valor).trim()) {
                params.push(String(valor).trim());
                // Comparacion SIN distinguir mayusculas/espacios: "Carla Zuñiga"
                // debe encontrar tambien "CARLA ZUÑIGA" y "Carla  Zuñiga "
                filtros.push(`LOWER(TRIM(${campo})) = LOWER(TRIM($${params.length}))`);
            }
        };
        addFiltro('cliente', req.query.cliente);
        addFiltro('familia', req.query.familia);
        addFiltro('grupo', req.query.grupo);
        addFiltro('vendedor', req.query.vendedor);
        addFiltro('entrega', req.query.entrega);
        const where = filtros.length ? ' WHERE ' + filtros.join(' AND ') : '';
        const r = await query(`${BASE_SQL}
            SELECT TO_CHAR(fecha, 'YYYY-MM') AS mes, grupo, familia, vendedor, entrega, cliente,
                   SUM(unidades)::int AS unidades,
                   ROUND(SUM(kilos)::numeric, 2) AS kilos,
                   ROUND(SUM(m2)::numeric, 2) AS m2,
                   ROUND(SUM(ml)::numeric, 2) AS ml
            FROM base${where}
            GROUP BY 1, 2, 3, 4, 5, 6`, params);
        // Dias CON entrega por mes (no aditivos entre grupos): el frontend suma
        // los dias de los meses filtrados para los KPIs de dias y tons/dia.
        const diasMes = await query(`${BASE_SQL}
            SELECT TO_CHAR(fecha, 'YYYY-MM') AS mes, COUNT(DISTINCT fecha) AS dias
            FROM base${where} GROUP BY 1 ORDER BY 1`, params);
        // CONSUMO DE MATERIA PRIMA (receta BOM): cada entrega se descompone en
        // las MP de la receta de su codigo. kilos_mp = m2 * espesor_mp * cantidad
        // receta * 2.5 (la suma por MP = los kilos totales del producto).
        const mpRows = await query(`
            WITH base AS (
                SELECT t.fecha AS fecha, t.cantidad AS unidades,
                       (o.ancho * o.alto / 1000000.0) * t.cantidad AS m2,
                       (2.0 * (o.ancho + o.alto) / 1000.0) * t.cantidad AS ml,
                       COALESCE(NULLIF(TRIM(o.vendedor), ''), ped.vendedor, '') AS vendedor,
                       COALESCE(NULLIF(TRIM(o.cliente), ''), ped.cliente, '') AS cliente,
                       COALESCE(pc.familia, 'Sin familia') AS familia,
                       COALESCE(pc.grupo, 'Sin grupo') AS grupo,
                       COALESCE(NULLIF(TRIM(ped.ruta), ''), NULLIF(TRIM(o.tipo_entrega), ''), 'Sin dato') AS entrega,
                       o.codigo_producto AS codigo_producto
                FROM producto_terminado_hist t
                LEFT JOIN (SELECT enlace_access, MIN(id) AS id FROM produccion_ordenes
                           WHERE es_historico = TRUE GROUP BY 1) eo ON eo.enlace_access = t.enlace
                LEFT JOIN produccion_ordenes o ON o.id = eo.id
                LEFT JOIN pedidos ped ON ped.numero_pedido = o.pedido_sap_id
                LEFT JOIN produccion_codigos pc ON LOWER(TRIM(pc.codigo)) = LOWER(TRIM(o.codigo_producto))
                WHERE ($1::date IS NULL OR t.fecha >= $1) AND ($2::date IS NULL OR t.fecha <= $2)
            )
            SELECT TO_CHAR(fecha, 'YYYY-MM') AS mes, mp.codigo_mp AS mp, mp.nombre AS mp_nombre,
                   mp.espesor_mm AS espesor,
                   SUM(b.unidades)::int AS unidades,
                   ROUND(SUM(b.m2)::numeric, 2) AS m2,
                   ROUND(SUM(b.m2 * mp.espesor_mm * COALESCE(rb.cantidad, 1) * 2.5)::numeric, 2) AS kilos,
                   ROUND(SUM(b.ml)::numeric, 2) AS ml
            FROM base b
            JOIN recetas_bom rb ON LOWER(TRIM(rb.codigo_sap_padre)) = LOWER(TRIM(b.codigo_producto))
            JOIN materias_primas mp ON mp.id = rb.materia_prima_id
            ${where}
            GROUP BY 1, 2, 3, 4`, params);
        // Colores de los grupos: los DEFINIDOS en Configuracion > Grupos
        // (produccion_capacidad_grupo.color) para que el dashboard use exactamente
        // los mismos colores que el resto del sistema.
        const colRes = await query('SELECT grupo, color FROM produccion_capacidad_grupo');
        const colores = {};
        for (const g of colRes.rows) if (g.color) colores[g.grupo] = g.color;
        res.json({ filas: r.rows, dias_por_mes: diasMes.rows, por_mp: mpRows.rows, colores });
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
            UNION ALL SELECT 'familia', familia, COUNT(*) FROM base GROUP BY familia
            UNION ALL SELECT 'grupo', grupo, COUNT(*) FROM base GROUP BY grupo
            UNION ALL SELECT 'vendedor', vendedor, COUNT(*) FROM base GROUP BY vendedor
            UNION ALL SELECT 'entrega', entrega, COUNT(*) FROM base GROUP BY entrega`, [null, null]);
        res.json({ items: r.rows });
    } catch (e) { next(e); }
});

module.exports = router;
