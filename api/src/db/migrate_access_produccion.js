// ============================================================
// MIGRACIÓN HISTÓRICA: Access (SYSPROD) → VitroFlow
// MÓDULOS: 02 Fabricación · 03 Producto terminado · 09 Reposiciones
// ============================================================
// Origen (TSV exportados por access_export2.ps1):
//   fab_E / fab_D  = 02_Registro de fabricacion (E/D) -> fabricacion_historica
//   pt_E  / pt_D   = 03_Producto terminado (E/D)     -> producto_terminado_hist
//   repo_E/repo_D  = 09_Reposicion interna (E/D)     -> mermas (tabla real)
//
// Uso (manual): node src/db/migrate_access_produccion.js
// Re-ejecutable: limpia es_historico / creado_por='MIGRACION_ACCESS' previo.
// ============================================================
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { Pool } = require('pg');

// Lectura manual del .env (sin dependencia dotenv)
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
// Hora HH:MM:SS desde un datetime de Access (base 1899-12-30)
const hora = (v) => {
    const s = txt(v);
    const m = s.match(/\d{2}:\d{2}(:\d{2})?/);
    return m ? (m[0].length === 5 ? m[0] + ':00' : m[0]) : null;
};

async function leerTsv(nombre) {
    const filas = [];
    const rl = readline.createInterface({
        input: fs.createReadStream(path.join(TSV_DIR, nombre), { encoding: 'utf8' }),
        crlfDelay: Infinity
    });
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

async function insertarLotes(client, sql, filas, tamLote, armarParams, sufijo = '') {
    let insertadas = 0;
    for (let i = 0; i < filas.length; i += tamLote) {
        const lote = filas.slice(i, i + tamLote);
        const params = [];
        const values = lote.map((f) => {
            const p = armarParams(f);
            p.forEach(v => params.push(v));
            return `(${p.map((_, k) => `$${params.length - p.length + k + 1}`).join(',')})`;
        }).join(',');
        const r = await client.query(sql + values + sufijo, params);
        insertadas += r.rowCount;
    }
    return insertadas;
}

// ============ MAPEO máquina/área de Access -> estaciones_maestras ============
// estaciones: 1 Corte · 11 Corte Laminado · 2 Pulido Rect Arq · 18 Pulido Rect Carr
// 3 Radio o Pulido Manual · 17 Pulido CNC · 4 Mecanizado · 5 Ventana
// 6 Pintado Arq · 12 Pintado Car · 7 Templado · 9 Laminado VM · 8 Armado
function mapEstacion(texto) {
    const t = txt(texto).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (!t || t === 'no encontrado' || t.includes('gastado')) return null;
    if (t.includes('laminado') && (t.includes('corle') || t.includes('corte'))) return 11;
    if (t.includes('corte')) return 1;
    if (t.includes('templado') || t.includes('horno')) return 7;
    if (t.includes('perf') || t.includes('taladro') || t.includes('mecanizado')) return 4;
    if ((t.includes('pulido') && t.includes('cnc')) || t.includes('cnc glassman') || t.includes('cnc denver')) return 17;
    if (t.includes('rect')) return t.includes('deway') ? 18 : 2; // Deway = carroceria
    if (t.includes('radio') || t.includes('pulpo') || t.includes('huincha') || t.includes('somaca') || t === 'pulido') return 3;
    if (t.includes('pintado') && (t.includes('car') || t.includes('carroc'))) return 12;
    if (t.includes('pintado')) return 6;
    if (t.includes('armado')) return 8;
    if (t.includes('laminado') || t.includes('vmglass') || t === 'laminado vm') return 9;
    return null;
}

// Causa de merma: casing consistente + aliases de typos frecuentes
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
        console.log('== Migración fabricación / producto terminado / reposiciones ==');
        const [fabE, fabD, ptE, ptD, repoE, repoD] = await Promise.all([
            leerTsv('fab_E.tsv'), leerTsv('fab_D.tsv'),
            leerTsv('pt_E.tsv'), leerTsv('pt_D.tsv'),
            leerTsv('repo_E.tsv'), leerTsv('repo_D.tsv')
        ]);
        console.log(`TSV: fab E=${fabE.length} D=${fabD.length} | pt E=${ptE.length} D=${ptD.length} | repo E=${repoE.length} D=${repoD.length}`);

        await client.query('BEGIN');

        // --- Tablas nuevas (idempotente) ---
        console.log('Creando tablas...');
        await client.query(`CREATE TABLE IF NOT EXISTS fabricacion_historica (
            id SERIAL PRIMARY KEY, parte_id INTEGER, fecha DATE, turno VARCHAR(20),
            maquina VARCHAR(100), estacion_id INTEGER, operador VARCHAR(150),
            hr_inicio TIME, hr_termino TIME, ov VARCHAR(30), item INTEGER,
            unidades INTEGER DEFAULT 0, hr_ingreso TIMESTAMP, enlace VARCHAR(50),
            es_historico BOOLEAN DEFAULT TRUE, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)`);
        await client.query(`CREATE TABLE IF NOT EXISTS producto_terminado_hist (
            id SERIAL PRIMARY KEY, parte_id INTEGER, fecha DATE, hora TIMESTAMP,
            responsable VARCHAR(100), atril VARCHAR(50), ov VARCHAR(30), item INTEGER,
            cantidad INTEGER DEFAULT 0, enlace VARCHAR(50),
            es_historico BOOLEAN DEFAULT TRUE, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)`);
        await client.query('CREATE INDEX IF NOT EXISTS idx_fab_hist_fecha ON fabricacion_historica(fecha)');
        await client.query('CREATE INDEX IF NOT EXISTS idx_fab_hist_enlace ON fabricacion_historica(enlace)');
        await client.query('CREATE INDEX IF NOT EXISTS idx_pt_hist_fecha ON producto_terminado_hist(fecha)');

        // --- Limpieza previa (re-ejecutable) ---
        await client.query('DELETE FROM fabricacion_historica WHERE es_historico = TRUE');
        await client.query('DELETE FROM producto_terminado_hist WHERE es_historico = TRUE');
        await client.query(`DELETE FROM mermas WHERE creado_por = 'MIGRACION_ACCESS'`);
        // Columnas de reposiciones: causa, subcausa, area y responsables (del Access)
        await client.query('ALTER TABLE mermas ADD COLUMN IF NOT EXISTS subcausa VARCHAR(150)');
        await client.query('ALTER TABLE mermas ADD COLUMN IF NOT EXISTS area_texto VARCHAR(150)');
        await client.query('ALTER TABLE mermas ADD COLUMN IF NOT EXISTS responsable_area VARCHAR(100)');
        await client.query('ALTER TABLE mermas ADD COLUMN IF NOT EXISTS responsable_nombre VARCHAR(255)');

        // ============ 02 FABRICACIÓN -> fabricacion_historica ============
        console.log('Procesando fabricación...');
        const fabEMap = new Map();
        for (const e of fabE) fabEMap.set(num(e.Id), e);

        const fabRows = [];
        for (const d of fabD) {
            const e = fabEMap.get(num(d.ID_ERDF));
            fabRows.push({
                parteId: num(d.ID_ERDF),
                fecha: e ? fecha(e.Fecha) : null,
                turno: e ? txt(e.Turno) : null,
                maquina: e ? txt(e.Maquina) : null,
                estacion: e ? mapEstacion(e.Maquina) : null,
                operador: e ? (txt(e.Operador) || null) : null,
                hrInicio: e ? hora(e['HrInicio']) : null,
                hrTermino: e ? hora(e['HrTermino']) : null,
                ov: txt(d.OV), item: num(d.Item) || 1,
                unidades: num(d.Unfab) || 0,
                hrIngreso: fecha(d['Hr_ingreso']),
                enlace: txt(d.Enlace) || null
            });
        }
        const insFab = await insertarLotes(client,
            `INSERT INTO fabricacion_historica (parte_id, fecha, turno, maquina, estacion_id, operador,
             hr_inicio, hr_termino, ov, item, unidades, hr_ingreso, enlace) VALUES `,
            fabRows, 500,
            f => [f.parteId, f.fecha, f.turno, f.maquina, f.estacion, f.operador,
                  f.hrInicio, f.hrTermino, f.ov, f.item, f.unidades, f.hrIngreso, f.enlace]);
        console.log(`Fabricación insertada: ${insFab}`);

        // ============ 03 PRODUCTO TERMINADO -> producto_terminado_hist ============
        console.log('Procesando producto terminado...');
        const ptEMap = new Map();
        for (const e of ptE) ptEMap.set(num(e.Id), e);

        const ptRows = [];
        for (const d of ptD) {
            const e = ptEMap.get(num(d.Id));
            ptRows.push({
                parteId: num(d.Id),
                fecha: e ? fecha(e.Fecha) : null,
                hora: e ? fecha(e.Hora) : null,
                responsable: e ? txt(e.Responsable) : null,
                atril: e ? txt(e.Atril) : null,
                ov: txt(d.Ov), item: num(d.Item) || 1,
                cantidad: num(d.Entrega) || 0,
                enlace: txt(d.Enlace) || null
            });
        }
        const insPt = await insertarLotes(client,
            `INSERT INTO producto_terminado_hist (parte_id, fecha, hora, responsable, atril, ov, item, cantidad, enlace) VALUES `,
            ptRows, 500,
            p => [p.parteId, p.fecha, p.hora, p.responsable, p.atril, p.ov, p.item, p.cantidad, p.enlace]);
        console.log(`Producto terminado insertado: ${insPt}`);

        // ============ 09 REPOSICIONES -> mermas ============
        console.log('Procesando reposiciones...');
        // mermas.orden_produccion_id es NOT NULL: se vincula por enlace_access
        // (OV'Item) de la orden migrada. Las sin orden se saltean y se reportan.
        const ordMap = new Map();
        const ordDb = await client.query('SELECT id, enlace_access, metros_cuadrados, cantidad FROM produccion_ordenes WHERE es_historico = TRUE');
        for (const o of ordDb.rows) {
            const k = txt(o.enlace_access);
            if (k && !ordMap.has(k)) ordMap.set(k, o);
        }

        const repoEMap = new Map();
        for (const e of repoE) repoEMap.set(num(e.Id), e);

        const mermaRows = [];
        let sinOrden = 0;
        for (const d of repoD) {
            const e = repoEMap.get(num(d.Idrepo));
            const orden = ordMap.get(txt(d.Enlace));
            if (!orden) { sinOrden++; continue; }
            const cantidad = num(d.Cantidad) || 1;
            const m2Unidad = Number(orden.cantidad) > 0 ? Number(orden.metros_cuadrados) / Number(orden.cantidad) : 0;
            const obs = [txt(d.SubCausa), txt(d.Responsable) ? txt(d.Responsable) + ': ' + txt(d['NombreResponsable']) : txt(d['NombreResponsable']),
                         txt(d.Area) ? 'Área: ' + txt(d.Area) : '', txt(d.Cara) ? 'Cara ' + txt(d.Cara) : ''].filter(Boolean).join(' | ');
            mermaRows.push({
                ordenId: orden.id,
                estacion: mapEstacion(d.Area),
                causa: normCausa(d.Causa),
                subcausa: txt(d.SubCausa) || null,
                areaTexto: txt(d.Area) || null,
                respArea: txt(d.Responsable) || null,
                respNombre: txt(d['NombreResponsable']) || null,
                cantidad,
                obs,
                m2: Math.round(m2Unidad * cantidad * 10000) / 10000,
                // creado_por = marca de migración para poder limpiar en re-ejecución
                // (el nombre del responsable queda en observacion)
                creadoPor: 'MIGRACION_ACCESS',
                fecha: e ? fecha(e.Fecha) : null
            });
        }
        const insMer = await insertarLotes(client,
            `INSERT INTO mermas (orden_produccion_id, estacion_id, causa, subcausa, area_texto, responsable_area, responsable_nombre, cantidad, observacion, m2_mermados, creado_por, created_at) VALUES `,
            mermaRows, 400,
            m => [m.ordenId, m.estacion, m.causa, m.subcausa, m.areaTexto, m.respArea, m.respNombre, m.cantidad, m.obs || '', m.m2, m.creadoPor, m.fecha]);
        console.log(`Mermas insertadas: ${insMer} (sin orden asociada, saltadas: ${sinOrden})`);

        // --- Verificación ---
        const vFab = await client.query('SELECT COUNT(*) AS n, MIN(fecha) AS desde, MAX(fecha) AS hasta FROM fabricacion_historica');
        const vPt = await client.query('SELECT COUNT(*) AS n, MIN(fecha) AS desde, MAX(fecha) AS hasta FROM producto_terminado_hist');
        const vMer = await client.query(`SELECT COUNT(*) AS n, MIN(created_at) AS desde, MAX(created_at) AS hasta FROM mermas WHERE creado_por = 'MIGRACION_ACCESS'`);
        console.log('== VERIFICACIÓN ==');
        console.log('fabricacion_historica:', vFab.rows[0]);
        console.log('producto_terminado_hist:', vPt.rows[0]);
        console.log('mermas:', vMer.rows[0]);
        const est = await client.query(`SELECT e.nombre_estacion, COUNT(*) AS n FROM fabricacion_historica f
            LEFT JOIN estaciones_maestras e ON e.id = f.estacion_id
            GROUP BY e.nombre_estacion ORDER BY n DESC`);
        console.table(est.rows);

        await client.query('COMMIT');
        console.log('MIGRACIÓN COMPLETADA');
    } catch (e) {
        await client.query('ROLLBACK').catch(() => {});
        console.error('ERROR:', e.stack || e.message);
        process.exitCode = 1;
    } finally {
        client.release();
        await pool.end();
    }
})();
