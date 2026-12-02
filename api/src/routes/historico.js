const express = require('express');
const router = express.Router();
const { query } = require('../config/database');
const { requireAnyPerm } = require('../middleware/permisos');

// El historico usa el mismo permiso que el modulo de reportes de produccion
const MOD = 'prod_reportes';
const canView = requireAnyPerm(MOD);

// Agrupacion por periodo: anio ('YYYY') o mes ('YYYY-MM')
const grupoExpr = (por) => por === 'mes' ? "TO_CHAR(fecha, 'YYYY-MM')" : "TO_CHAR(fecha, 'YYYY')";
const validarFechas = (s) => (typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s)) ? s : null;

// ===== Produccion por estacion y periodo =====
// Une el historico migrado de Access (fabricacion_historica) con la produccion
// registrada en el sistema actual (cola_produccion_pasos.cantidad_real): una
// sola verdad para los reportes, sin importar de donde venga el registro.
router.get('/api/historico/produccion', canView, async (req, res, next) => {
    try {
        const desde = validarFechas(req.query.desde);
        const hasta = validarFechas(req.query.hasta);
        const g = grupoExpr(req.query.por);
        const r = await query(`
            WITH prod AS (
                SELECT f.fecha AS fecha, COALESCE(e.nombre_estacion, f.maquina) AS estacion, f.unidades AS unidades
                FROM fabricacion_historica f
                LEFT JOIN estaciones_maestras e ON e.id = f.estacion_id
                WHERE ($1::date IS NULL OR f.fecha >= $1) AND ($2::date IS NULL OR f.fecha <= $2)
                UNION ALL
                SELECT COALESCE(p.fecha_turno, p.hora_inicio::date), e.nombre_estacion, p.cantidad_real
                FROM cola_produccion_pasos p
                JOIN estaciones_maestras e ON e.id = p.estacion_id
                WHERE p.cantidad_real IS NOT NULL
                  AND ($1::date IS NULL OR COALESCE(p.fecha_turno, p.hora_inicio::date) >= $1)
                  AND ($2::date IS NULL OR COALESCE(p.fecha_turno, p.hora_inicio::date) <= $2)
            )
            SELECT ${g} AS periodo, estacion,
                   SUM(unidades)::int AS unidades, COUNT(*) AS registros
            FROM prod
            GROUP BY 1, 2
            ORDER BY 1, 2`, [desde, hasta]);
        res.json(r.rows);
    } catch (e) { next(e); }
});

// ===== Entregas de producto terminado a bodega =====
router.get('/api/historico/entregas', canView, async (req, res, next) => {
    try {
        const desde = validarFechas(req.query.desde);
        const hasta = validarFechas(req.query.hasta);
        const g = grupoExpr(req.query.por);
        const r = await query(`
            SELECT ${g} AS periodo,
                   SUM(cantidad)::int AS unidades, COUNT(*) AS registros
            FROM producto_terminado_hist
            WHERE ($1::date IS NULL OR fecha >= $1) AND ($2::date IS NULL OR fecha <= $2)
            GROUP BY 1 ORDER BY 1`, [desde, hasta]);
        res.json(r.rows);
    } catch (e) { next(e); }
});

// ===== Mermas / reposiciones internas por causa =====
// Incluye las migradas de Access y las que se registren en el sistema actual.
router.get('/api/historico/mermas', canView, async (req, res, next) => {
    try {
        const desde = validarFechas(req.query.desde);
        const hasta = validarFechas(req.query.hasta);
        const g = grupoExpr(req.query.por).replace('fecha', 'created_at::date');
        const r = await query(`
            SELECT ${g} AS periodo, causa,
                   SUM(cantidad)::int AS cantidad, COUNT(*) AS registros,
                   ROUND(SUM(m2_mermados)::numeric, 2) AS m2
            FROM mermas
            WHERE ($1::date IS NULL OR created_at::date >= $1) AND ($2::date IS NULL OR created_at::date <= $2)
            GROUP BY 1, 2
            ORDER BY 1, 2`, [desde, hasta]);
        res.json(r.rows);
    } catch (e) { next(e); }
});

module.exports = router;
