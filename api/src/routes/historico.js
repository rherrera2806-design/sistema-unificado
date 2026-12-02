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

// Base comun: cada registro de produccion (historico Access + sistema actual)
// con su orden, cliente, vendedor, familia/grupo del catalogo y tipo de entrega.
const BASE_SQL = `
    WITH base AS (
        SELECT f.fecha AS fecha, f.unidades AS unidades,
               ${M2_UNIDAD} * f.unidades AS m2,
               ${KG_UNIDAD} * f.unidades AS kilos,
               ${ML_UNIDAD} * f.unidades AS ml,
               COALESCE(NULLIF(TRIM(o.vendedor), ''), ped.vendedor, '') AS vendedor,
               COALESCE(NULLIF(TRIM(o.cliente), ''), ped.cliente, '') AS cliente,
               COALESCE(pc.familia, 'Sin familia') AS familia,
               COALESCE(pc.grupo, 'Sin grupo') AS grupo,
               COALESCE(NULLIF(TRIM(o.tipo_entrega), ''), NULLIF(TRIM(ped.ruta), ''), 'Sin dato') AS entrega
        FROM fabricacion_historica f
        JOIN (SELECT enlace_access, MIN(id) AS id FROM produccion_ordenes
              WHERE es_historico = TRUE GROUP BY 1) eo ON eo.enlace_access = f.enlace
        JOIN produccion_ordenes o ON o.id = eo.id
        LEFT JOIN pedidos ped ON ped.numero_pedido = o.pedido_sap_id
        LEFT JOIN produccion_codigos pc ON LOWER(TRIM(pc.codigo)) = LOWER(TRIM(o.codigo_producto))
        WHERE ($1::date IS NULL OR f.fecha >= $1) AND ($2::date IS NULL OR f.fecha <= $2)
        UNION ALL
        SELECT COALESCE(p.fecha_turno, p.hora_inicio::date), p.cantidad_real,
               ${M2_UNIDAD} * p.cantidad_real,
               ${KG_UNIDAD} * p.cantidad_real,
               ${ML_UNIDAD} * p.cantidad_real,
               COALESCE(NULLIF(TRIM(o.vendedor), ''), ped.vendedor, ''),
               COALESCE(NULLIF(TRIM(o.cliente), ''), ped.cliente, ''),
               COALESCE(pc.familia, 'Sin familia'),
               COALESCE(pc.grupo, 'Sin grupo'),
               COALESCE(NULLIF(TRIM(o.tipo_entrega), ''), NULLIF(TRIM(ped.ruta), ''), 'Sin dato')
        FROM cola_produccion_pasos p
        JOIN produccion_ordenes o ON o.id = p.orden_produccion_id
        LEFT JOIN pedidos ped ON ped.numero_pedido = o.pedido_sap_id
        LEFT JOIN produccion_codigos pc ON LOWER(TRIM(pc.codigo)) = LOWER(TRIM(o.codigo_producto))
        WHERE p.cantidad_real IS NOT NULL
          AND ($1::date IS NULL OR COALESCE(p.fecha_turno, p.hora_inicio::date) >= $1)
          AND ($2::date IS NULL OR COALESCE(p.fecha_turno, p.hora_inicio::date) <= $2)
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
                filtros.push(`${campo} = $${params.length}`);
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
        const dias = await query(`${BASE_SQL}
            SELECT COUNT(DISTINCT fecha) AS dias, COUNT(DISTINCT mes) AS meses FROM (
                SELECT fecha, TO_CHAR(fecha, 'YYYY-MM') AS mes FROM base${where}
            ) t`, params);
        res.json({ filas: r.rows, dias: Number(dias.rows[0].dias || 0), meses: Number(dias.rows[0].meses || 0) });
    } catch (e) { next(e); }
});

// ===== Listas para los filtros del dashboard =====
router.get('/api/historico/filtros', canView, async (req, res, next) => {
    try {
        const r = await query(`${BASE_SQL}
            SELECT DISTINCT cliente, familia, grupo, vendedor, entrega FROM base`, [null, null]);
        const cols = { clientes: new Set(), familias: new Set(), grupos: new Set(), vendedores: new Set(), entregas: new Set() };
        for (const row of r.rows) {
            if (row.cliente) cols.clientes.add(row.cliente);
            if (row.familia) cols.familias.add(row.familia);
            if (row.grupo) cols.grupos.add(row.grupo);
            if (row.vendedor) cols.vendedores.add(row.vendedor);
            if (row.entrega) cols.entregas.add(row.entrega);
        }
        res.json({
            clientes: [...cols.clientes].sort(),
            familias: [...cols.familias].sort(),
            grupos: [...cols.grupos].sort(),
            vendedores: [...cols.vendedores].sort(),
            entregas: [...cols.entregas].sort()
        });
    } catch (e) { next(e); }
});

module.exports = router;
