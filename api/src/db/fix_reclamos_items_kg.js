// ============================================================
// REPARA los kg y m2 de los items de reclamos/devoluciones.
// Se recalculan desde la orden (mismo criterio que las mermas) los
// items que corresponden a una orden; los que no, quedan tal cual.
// Motivo: habia items con kg inflados 10-100x por captura con
// unidades equivocadas (distorsionaban los kg de devoluciones del
// Power BI: kilos parecidos a la merma interna con la mitad de valor).
// RE-EJECUTABLE: solo escribe los items que realmente cambian.
// Uso: node src/db/fix_reclamos_items_kg.js
// ============================================================
const fs = require('fs');
const path = require('path');

// Cargar api/.env si DATABASE_URL no viene del entorno (para correrlo desde
// la maquina local contra la base de Railway)
if (!process.env.DATABASE_URL) {
    try {
        const envFile = path.join(__dirname, '..', '..', '.env');
        for (const linea of fs.readFileSync(envFile, 'utf8').split('\n')) {
            const m = linea.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
            if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
        }
    } catch (e) { /* sin .env: se usa el entorno */ }
}

const { query } = require('../config/database');
const { recalcularItemsDesdeOrden } = require('../services/reclamosItems');

(async () => {
    const { rows } = await query(`
        SELECT id, numero_orden, items FROM reclamos_devoluciones
        WHERE items IS NOT NULL AND items <> '[]'::jsonb AND COALESCE(TRIM(numero_orden), '') <> ''
        ORDER BY id`);
    let reclamos = 0, itemsTocados = 0, kgAntes = 0, kgDespues = 0;
    for (const r of rows) {
        let items;
        try { items = typeof r.items === 'string' ? JSON.parse(r.items) : r.items; } catch (e) { continue; }
        if (!Array.isArray(items) || !items.length) continue;
        const antes = JSON.stringify(items);
        const kgA = items.reduce((a, it) => a + (Number(it.kg) || 0), 0);
        await recalcularItemsDesdeOrden(r.numero_orden, items);
        if (JSON.stringify(items) !== antes) {
            const kgD = items.reduce((a, it) => a + (Number(it.kg) || 0), 0);
            await query('UPDATE reclamos_devoluciones SET items = $1 WHERE id = $2', [JSON.stringify(items), r.id]);
            reclamos++;
            itemsTocados += items.length;
            kgAntes += kgA;
            kgDespues += kgD;
            console.log('  reclamo', r.id, '| ov', r.numero_orden, '| kg', kgA.toFixed(1), '->', kgD.toFixed(1));
        }
    }
    console.log('Reclamos corregidos:', reclamos, '| items revisados de esos:', itemsTocados);
    console.log('kg en esos reclamos:', Math.round(kgAntes), '->', Math.round(kgDespues));
    process.exit(0);
})().catch(e => { console.error('FALLO:', e); process.exit(1); });
