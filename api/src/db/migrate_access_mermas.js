// ============================================================
// MIGRACION EXPRESS: solo las MERMAS/REPOSICIONES internas (09)
// Agrega las columnas subcausa/area/responsable y recarga las mermas
// desde el Access sin tocar fabricacion ni producto terminado.
// Re-ejecutable: limpia las de la migracion y las reinserta.
// ============================================================
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { Pool } = require('pg');

const envPath = path.join(__dirname, '../../.env');
if (fs.existsSync(envPath)) {
    for (const linea of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
        const m = linea.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
        if (m && process.env[m[1]] == null) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
}
const TSV_DIR = process.env.ACCESS_TSV_DIR || 'C:\\Users\\lenovo\\AppData\\Local\\Temp\\opencode\\access_export';
const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: (process.env.DATABASE_URL || '').includes('railway') ? { rejectUnauthorized: false } : false
});

const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : null; };
const txt = (v) => String(v == null ? '' : v).trim();
const fecha = (v) => {
    const s = txt(v);
    if (!s) return null;
    const d = new Date(s.replace(' ', 'T'));
    return isNaN(d) ? null : s.slice(0, 19).replace('T', ' ');
};
async function leerTsv(nombre) {
    const filas = [];
    const rl = readline.createInterface({ input: fs.createReadStream(path.join(TSV_DIR, nombre), { encoding: 'utf8' }), crlfDelay: Infinity });
    let cols = null;
    for await (const linea of rl) {
        if (!cols) { cols = linea.split('\t'); continue; }
        const partes = linea.split('\t');
        const fila = {};
        for (let i = 0; i < cols.length; i++) fila[cols[i]] = partes[i] != null ? partes[i] : '';
        filas.push(fila);
    }
    return filas;
}
function mapEstacion(texto) {
    const t = txt(texto).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (!t || t === 'no encontrado' || t.includes('gastado')) return null;
    if (t.includes('laminado') && (t.includes('corle') || t.includes('corte'))) return 11;
    if (t.includes('corte')) return 1;
    if (t.includes('templado') || t.includes('horno')) return 7;
    if (t.includes('perf') || t.includes('taladro') || t.includes('mecanizado')) return 4;
    if ((t.includes('pulido') && t.includes('cnc')) || t.includes('cnc glassman') || t.includes('cnc denver')) return 17;
    if (t.includes('rect')) return t.includes('deway') ? 18 : 2;
    if (t.includes('radio') || t.includes('pulpo') || t.includes('huincha') || t.includes('somaca') || t === 'pulido') return 3;
    if (t.includes('pintado') && (t.includes('car') || t.includes('carroc'))) return 12;
    if (t.includes('pintado')) return 6;
    if (t.includes('armado')) return 8;
    if (t.includes('laminado') || t.includes('vmglass') || t === 'laminado vm') return 9;
    return null;
}
function normCausa(v) {
    let c = txt(v);
    if (!c) return 'Sin causa';
    const alias = { 'fala de templado': 'Falla de templado', 'materia prima': 'Materia prima', 'dimensiona': 'Dimensional', 'error de plano': 'Error de plano', 'quiebre': 'Quiebre', 'raya': 'Raya', 'laminado': 'Laminado' };
    const key = c.toLowerCase();
    if (alias[key]) return alias[key];
    return c.charAt(0).toUpperCase() + c.slice(1);
}

(async () => {
    const client = await pool.connect();
    try {
        console.log('== Migracion express de MERMAS ==');
        const [repoE, repoD] = await Promise.all([leerTsv('repo_E.tsv'), leerTsv('repo_D.tsv')]);
        console.log(`TSV: repo E=${repoE.length} D=${repoD.length}`);
        await client.query('BEGIN');
        await client.query('ALTER TABLE mermas ADD COLUMN IF NOT EXISTS subcausa VARCHAR(150)');
        await client.query('ALTER TABLE mermas ADD COLUMN IF NOT EXISTS area_texto VARCHAR(150)');
        await client.query('ALTER TABLE mermas ADD COLUMN IF NOT EXISTS responsable_area VARCHAR(100)');
        await client.query('ALTER TABLE mermas ADD COLUMN IF NOT EXISTS responsable_nombre VARCHAR(255)');
        await client.query(`DELETE FROM mermas WHERE creado_por = 'MIGRACION_ACCESS'`);
        const ordMap = new Map();
        const ordDb = await client.query('SELECT id, enlace_access, metros_cuadrados, cantidad FROM produccion_ordenes WHERE es_historico = TRUE');
        for (const o of ordDb.rows) {
            const k = txt(o.enlace_access);
            if (k && !ordMap.has(k)) ordMap.set(k, o);
        }
        const repoEMap = new Map();
        for (const e of repoE) repoEMap.set(num(e.Id), e);
        const filas = [];
        let sinOrden = 0;
        for (const d of repoD) {
            const e = repoEMap.get(num(d.Idrepo));
            const orden = ordMap.get(txt(d.Enlace));
            if (!orden) { sinOrden++; continue; }
            const cantidad = num(d.Cantidad) || 1;
            const m2Unidad = Number(orden.cantidad) > 0 ? Number(orden.metros_cuadrados) / Number(orden.cantidad) : 0;
            const obs = [txt(d.SubCausa), txt(d.Responsable) ? txt(d.Responsable) + ': ' + txt(d['NombreResponsable']) : txt(d['NombreResponsable']),
                         txt(d.Area) ? 'Área: ' + txt(d.Area) : '', txt(d.Cara) ? 'Cara ' + txt(d.Cara) : ''].filter(Boolean).join(' | ');
            filas.push([orden.id, mapEstacion(d.Area), normCausa(d.Causa), txt(d.SubCausa) || null, txt(d.Area) || null,
                        txt(d.Responsable) || null, txt(d['NombreResponsable']) || null, cantidad, obs,
                        Math.round(m2Unidad * cantidad * 10000) / 10000, 'MIGRACION_ACCESS', e ? fecha(e.Fecha) : null]);
        }
        console.log(`Mermas a insertar: ${filas.length} (sin orden: ${sinOrden})`);
        for (let i = 0; i < filas.length; i += 500) {
            const lote = filas.slice(i, i + 500);
            const params = [];
            const values = lote.map(p => {
                p.forEach(v => params.push(v));
                return `(${p.map((_, k) => `$${params.length - p.length + k + 1}`).join(',')})`;
            }).join(',');
            await client.query(`INSERT INTO mermas (orden_produccion_id, estacion_id, causa, subcausa, area_texto, responsable_area, responsable_nombre, cantidad, observacion, m2_mermados, creado_por, created_at) VALUES ${values}`, params);
        }
        await client.query('COMMIT');
        const v = await client.query(`SELECT COUNT(*) AS n, COUNT(subcausa) AS con_subcausa, COUNT(responsable_area) AS con_resp FROM mermas WHERE creado_por = 'MIGRACION_ACCESS'`);
        console.log('VERIFICACION:', v.rows[0]);
        console.log('MIGRACION EXPRESS COMPLETADA');
    } catch (e) {
        await client.query('ROLLBACK').catch(() => {});
        console.error('ERROR:', e.message);
        process.exitCode = 1;
    } finally {
        client.release();
        await pool.end();
    }
})();
