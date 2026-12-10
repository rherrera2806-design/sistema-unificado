// ============================================================
// Migra la matriz de responsables/motivos al modelo de 3 NIVELES:
//   Responsable -> Area involucrada -> Tipo de problema/causa
// Los grupos que eran procesos de planta (Corte, Laminado, Mecanizado,
// Pintado, Pulido, Temple) pasan a ser AREAS de 'Producción'. Los
// responsables oficiales se normalizan (tildes) y quedan en su orden.
// RE-EJECUTABLE: solo actualiza lo que no esta en el formato nuevo.
// Uso: node src/db/fix_matriz_3niveles.js
// ============================================================
const fs = require('fs');
const path = require('path');
if (!process.env.DATABASE_URL) {
    try {
        for (const linea of fs.readFileSync(path.join(__dirname, '..', '..', '.env'), 'utf8').split('\n')) {
            const m = linea.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
            if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
        }
    } catch (e) { /* sin .env */ }
}
const { query } = require('../config/database');

const norm = (s) => String(s || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// Procesos de planta -> AREA de Produccion
const A_PRODUCCION = {
    corte: 'Corte', laminado: 'Laminado', mecanizado: 'Mecanizado',
    pintado: 'Pintado', pulido: 'Pulido', temple: 'Templado', templado: 'Templado',
    armado: 'Armado', fabricacion: 'Fabricación'
};
// Responsables oficiales (canonico con tildes)
const RESP_CANON = {
    bodega: 'Bodega', instalacion: 'Instalación', cliente: 'Cliente',
    planificacion: 'Planificación', produccion: 'Producción', proveedor: 'Proveedor',
    transporte: 'Transporte', ventas: 'Ventas'
};

(async () => {
    await query(`ALTER TABLE matriz_responsables_motivos ADD COLUMN IF NOT EXISTS area VARCHAR(100) DEFAULT ''`);
    await query('DROP INDEX IF EXISTS idx_resp_motivo_unique');
    await query(`CREATE UNIQUE INDEX IF NOT EXISTS idx_resp_area_motivo
        ON matriz_responsables_motivos(responsable, area, motivo) WHERE activo = TRUE`);

    const { rows } = await query('SELECT id, responsable, area, motivo FROM matriz_responsables_motivos ORDER BY id');
    let movidos = 0, renombrados = 0, sinToque = 0;
    for (const r of rows) {
        const k = norm(r.responsable);
        let nuevoResp = r.responsable;
        let nuevaArea = r.area || '';
        if (A_PRODUCCION[k]) {
            nuevoResp = 'Producción';
            nuevaArea = A_PRODUCCION[k];
        } else if (RESP_CANON[k]) {
            nuevoResp = RESP_CANON[k];
            if (!nuevaArea) nuevaArea = '';
        }
        const cambioResp = nuevoResp !== r.responsable;
        const cambioArea = nuevaArea !== (r.area || '');
        if (!cambioResp && !cambioArea) { sinToque++; continue; }
        await query('UPDATE matriz_responsables_motivos SET responsable = $1, area = $2 WHERE id = $3',
            [nuevoResp, nuevaArea, r.id]);
        if (A_PRODUCCION[k]) { movidos++; console.log('  movido:', r.responsable, '/', r.motivo, '-> Producción /', nuevaArea); }
        else { renombrados++; console.log('  renombrado:', r.responsable, '->', nuevoResp); }
    }
    console.log('\nMovidos a Producción:', movidos, '| renombrados:', renombrados, '| sin cambios:', sinToque);

    // Resumen final
    const { rows: fin } = await query('SELECT responsable, area, COUNT(*)::int AS n FROM matriz_responsables_motivos GROUP BY 1, 2 ORDER BY 1, 2');
    console.log('\nMATRIZ FINAL:');
    let actual = '';
    for (const f of fin) {
        if (f.responsable !== actual) { actual = f.responsable; console.log('\n== ' + actual); }
        console.log('   [' + (f.area || 'sin área') + ']', f.n, 'causa(s)');
    }
    process.exit(0);
})().catch(e => { console.error('FALLO:', e); process.exit(1); });
