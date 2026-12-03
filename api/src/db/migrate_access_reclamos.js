// ============================================================
// MIGRACION EXPRESS: catalogo de MOTIVOS de reclamo (04_reclamos)
// y REPOSICIONES (09) si el Access las trae. Re-ejecutable.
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

async function existeTsv(nombre) { return fs.existsSync(path.join(TSV_DIR, nombre)); }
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

(async () => {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        // ---- 04_reclamos: catalogo de motivos (Area + Detalle + Responsable) ----
        if (await existeTsv('reclamos_cat.tsv')) {
            await client.query(`CREATE TABLE IF NOT EXISTS reclamos_motivos (
                id SERIAL PRIMARY KEY,
                id_access INTEGER,
                area VARCHAR(100) DEFAULT '',
                detalle VARCHAR(255) NOT NULL,
                responsable VARCHAR(150) DEFAULT '',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)`);
            await client.query('DELETE FROM reclamos_motivos');
            const cat = await leerTsv('reclamos_cat.tsv');
            const params = [];
            const values = cat.map((r, i) => {
                params.push(num(r.Id), txt(r.Area), txt(r.Detalle), txt(r.IdResponsable));
                const b = i * 4;
                return `($${b + 1}, $${b + 2}, $${b + 3}, $${b + 4})`;
            }).join(',');
            if (cat.length) {
                await client.query(`INSERT INTO reclamos_motivos (id_access, area, detalle, responsable) VALUES ${values}`, params);
            }
            console.log(`Catalogo de motivos de reclamo (04): ${cat.length} registros`);
        } else {
            console.log('04_reclamos: no exportado (se omite)');
        }
        await client.query('COMMIT');

        const rep = await client.query('SELECT area, COUNT(*) AS n FROM reclamos_motivos GROUP BY 1 ORDER BY 2 DESC');
        console.log('Motivos por area:');
        console.table(rep.rows);
    } catch (e) {
        await client.query('ROLLBACK').catch(() => {});
        console.error('ERROR:', e.message);
        process.exitCode = 1;
    } finally {
        client.release();
        await pool.end();
    }
})();
