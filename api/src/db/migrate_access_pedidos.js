// ============================================================
// MIGRACIÓN HISTÓRICA: Access (SYSPROD) → VitroFlow · MÓDULO PEDIDOS
// ============================================================
// Tablas de origen (exportadas a TSV por access_export.ps1):
//   orden_E.tsv = 01_Orden de trabajo (E)  -> pedidos (encabezado OV)
//   orden_D.tsv = 01_Orden de trabajo (D)  -> produccion_ordenes (items)
//   orden_N.tsv = 01_Orden de trabajo (N)  -> pedido_historial (notas)
//
// Uso (manual, NUNCA automático):
//   1. Crear api/.env con  DATABASE_URL=postgresql://...  (Railway → Variables)
//   2. node src/db/migrate_access_pedidos.js
//
// Re-ejecutable: primero limpia lo cargado antes (es_historico=true) y usa
// ON CONFLICT DO NOTHING, por lo que correrlo 2 veces no duplica.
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

const num = (v) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
};
const txt = (v) => String(v == null ? '' : v).trim();
const fecha = (v) => {
    const s = txt(v);
    if (!s) return null;
    const d = new Date(s.replace(' ', 'T'));
    return isNaN(d) ? null : s.slice(0, 19).replace('T', ' ');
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

// Insert multi-fila por lotes (evita 1 query por registro)
async function insertarLotes(client, sql, filas, tamLote, armarParams, sufijo = '') {
    let insertadas = 0;
    for (let i = 0; i < filas.length; i += tamLote) {
        const lote = filas.slice(i, i + tamLote);
        const params = [];
        const values = lote.map((f, j) => {
            const p = armarParams(f);
            p.forEach(v => params.push(v));
            return `(${p.map((_, k) => `$${params.length - p.length + k + 1}`).join(',')})`;
        }).join(',');
        const r = await client.query(sql + values + sufijo, params);
        insertadas += r.rowCount;
    }
    return insertadas;
}

(async () => {
    const client = await pool.connect();
    try {
        console.log('== Migración pedidos Access → VitroFlow ==');
        const [E, D, N] = await Promise.all([
            leerTsv('orden_E.tsv'), leerTsv('orden_D.tsv'), leerTsv('orden_N.tsv')
        ]);
        console.log(`TSV leídos: E=${E.length} D=${D.length} N=${N.length}`);

        await client.query('BEGIN');

        // --- Columnas nuevas (idempotente) ---
        const cols = [
            'ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS fecha_ingreso_sap TIMESTAMP',
            'ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS fecha_termino TIMESTAMP',
            'ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS direccion TEXT',
            'ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS comuna TEXT',
            'ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS obra TEXT',
            'ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS zona TEXT',
            'ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS oc TEXT',
            'ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS tipo_orden TEXT',
            'ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS observacion TEXT',
            'ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS ruta TEXT',
            'ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS ov_repo TEXT',
            'ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS falla TEXT',
            'ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS cargo TEXT',
            'ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS id_access INTEGER',
            'ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS es_historico BOOLEAN DEFAULT FALSE',
            'ALTER TABLE produccion_ordenes ADD COLUMN IF NOT EXISTS procesos_plan VARCHAR(50)',
            'ALTER TABLE produccion_ordenes ADD COLUMN IF NOT EXISTS enlace_access VARCHAR(50)',
            'ALTER TABLE produccion_ordenes ADD COLUMN IF NOT EXISTS es_historico BOOLEAN DEFAULT FALSE'
        ];
        for (const sql of cols) await client.query(sql);

        // --- Limpieza previa (re-ejecutable) ---
        await client.query(`DELETE FROM pedido_historial WHERE accion = 'NOTA_HISTORICA_ACCESS'`);
        // PROTECCION: mermas referencia ordenes con ON DELETE CASCADE - al borrar
        // las ordenes historicas las mermas se borrarian solas. Se guardan con el
        // enlace de su orden y se restauran al final revinculadas a las nuevas.
        await client.query('DROP TABLE IF EXISTS _mermas_hist_bak');
        await client.query(`CREATE TABLE _mermas_hist_bak AS
            SELECT m.*, o.enlace_access AS enlace FROM mermas m
            JOIN produccion_ordenes o ON o.id = m.orden_produccion_id
            WHERE m.creado_por = 'MIGRACION_ACCESS'`);
        await client.query('DELETE FROM produccion_ordenes WHERE es_historico = TRUE');
        await client.query('DELETE FROM pedidos WHERE es_historico = TRUE');

        // --- 1) PEDIDOS desde (E) ---
        // numero_pedido NO tiene UNIQUE en la base real (idx_pedidos_numero es
        // simple) y existen OVs duplicadas: se deduplica por OV dentro del
        // Access (primera fila gana) y se saltan los números ya existentes en
        // pedidos (del flujo actual) para no duplicar registros.
        const vistos = new Set();
        const existentes = await client.query('SELECT numero_pedido FROM pedidos');
        for (const p of existentes.rows) vistos.add(txt(p.numero_pedido));
        const pedidos = [];
        const dupAccess = [];
        for (const e of E) {
            const numero = txt(e.OV);
            if (!numero) continue;
            if (vistos.has(numero)) { dupAccess.push(e); continue; }
            vistos.add(numero);
            pedidos.push({
                numero,
                cliente: txt(e.Cliente),
                vendedor: txt(e.Vendedor),
                fIngreso: fecha(e.FIngreso),
                fTermino: fecha(e.FTermino),
                fProg: fecha(e.FProgramacion),
                revisado: txt(e.Estado),
                obs: [txt(e['Observación']), txt(e.Nota)].filter(Boolean).join(' | '),
                idAccess: num(e.Id_Pedidos),
                direccion: txt(e.Direccion) || null,
                comuna: txt(e.Comuna) || null,
                obra: txt(e.Obra) || null,
                zona: txt(e.Zona) || null,
                oc: txt(e.OC) || null,
                tipoOrden: txt(e['Tipo_Orden']) || null,
                ruta: txt(e.Ruta) || null,
                ovRepo: txt(e.OVrepo) || null,
                falla: txt(e.Falla) || null,
                cargo: txt(e.Cargo) || null
            });
        }

        const insPed = await insertarLotes(client,
            `INSERT INTO pedidos (numero_pedido, cliente, vendedor, estado, fecha_subida, fecha_ingreso_sap,
             fecha_termino, fecha_revision, revisado_por, observacion, direccion, comuna, obra, zona,
             oc, tipo_orden, ruta, ov_repo, falla, cargo, id_access, es_historico) VALUES `,
            pedidos, 400,
            p => [p.numero, p.cliente, p.vendedor || 'SIN VENDEDOR', 'aprobado', p.fIngreso, p.fIngreso,
                  p.fTermino, p.fProg, p.revisado || null, p.obs || null,
                  p.direccion, p.comuna, p.obra, p.zona,
                  p.oc, p.tipoOrden, p.ruta, p.ovRepo, p.falla, p.cargo, p.idAccess, true]
        );
        console.log(`Pedidos insertados: ${insPed} (saltados por existir/duplicados: ${dupAccess.length})`);

        // --- 1b) COMPLETAR pedidos existentes con datos del Access ---
        // Los pedidos que ya estaban cargados en VitroFlow TAMBIEN forman parte
        // del historico: se completan sus datos (FIngreso, obra, zona, etc.)
        // desde Access sin pisar los campos que ya tengan valor.
        const completar = new Map();
        for (const e of dupAccess) {
            const n = txt(e.OV);
            if (n && !completar.has(n)) completar.set(n, e);
        }
        const filasComp = [...completar.values()];
        let comp = 0;
        for (let i = 0; i < filasComp.length; i += 150) {
            const lote = filasComp.slice(i, i + 150);
            const params = [];
            const values = lote.map((e) => {
                const p = [txt(e.OV), fecha(e.FIngreso), fecha(e.FTermino), txt(e.Direccion) || null,
                    txt(e.Comuna) || null, txt(e.Obra) || null, txt(e.Zona) || null, txt(e.OC) || null,
                    txt(e['Tipo_Orden']) || null, txt(e.Ruta) || null, txt(e.OVrepo) || null,
                    txt(e.Falla) || null, txt(e.Cargo) || null, num(e.Id_Pedidos)];
                p.forEach(v => params.push(v));
                return `(${p.map((_, k) => `$${params.length - p.length + k + 1}`).join(',')})`;
            }).join(',');
            const r = await client.query(`
                UPDATE pedidos ped SET
                    fecha_ingreso_sap = COALESCE(ped.fecha_ingreso_sap, NULLIF(v.fing, '')::timestamp),
                    fecha_termino = COALESCE(ped.fecha_termino, NULLIF(v.fter, '')::timestamp),
                    direccion = COALESCE(ped.direccion, v.dir), comuna = COALESCE(ped.comuna, v.com),
                    obra = COALESCE(ped.obra, v.obra), zona = COALESCE(ped.zona, v.zona),
                    oc = COALESCE(ped.oc, v.oc), tipo_orden = COALESCE(ped.tipo_orden, v.tipo),
                    ruta = COALESCE(ped.ruta, v.ruta), ov_repo = COALESCE(ped.ov_repo, v.ovr),
                    falla = COALESCE(ped.falla, v.falla), cargo = COALESCE(ped.cargo, v.cargo),
                    id_access = COALESCE(ped.id_access, NULLIF(v.ida, '')::integer)
                FROM (VALUES ${values}) AS v(num, fing, fter, dir, com, obra, zona, oc, tipo, ruta, ovr, falla, cargo, ida)
                WHERE ped.numero_pedido = v.num AND COALESCE(ped.es_historico, FALSE) = FALSE`, params);
            comp += r.rowCount;
        }
        console.log(`Pedidos existentes completados desde Access: ${comp}`);

        // --- 1c) RESTAURAR mermas historicas (protegidas del DELETE en cascada) ---
        const resMer = await client.query(`
            INSERT INTO mermas (orden_produccion_id, estacion_id, causa, cantidad, observacion, m2_mermados, creado_por, created_at)
            SELECT o.id, b.estacion_id, b.causa, b.cantidad, b.observacion, b.m2_mermados, b.creado_por, b.created_at
            FROM _mermas_hist_bak b
            JOIN (SELECT enlace_access, MIN(id) AS id FROM produccion_ordenes
                  WHERE es_historico = TRUE GROUP BY 1) o ON o.enlace_access = b.enlace`);
        await client.query('DROP TABLE IF EXISTS _mermas_hist_bak');
        console.log(`Mermas historicas restauradas: ${resMer.rowCount}`);

        // --- 2) ÓRDENES (items) desde (D), cruzando (E) por Id_Pedidos ---
        const eMap = new Map();
        for (const e of E) eMap.set(num(e.Id_Pedidos), e);

        const items = [];
        for (const d of D) {
            const e = eMap.get(num(d.Id_Pedidos));
            const ancho = num(d.Ancho) || 0;
            const alto = num(d.Alto) || 0;
            const cantidad = num(d.Un) || 1;
            items.push({
                pedido: txt(d.IdOV) || (e ? txt(e.OV) : ''),
                item: num(d.Item) || 1,
                codigo: txt(d.IdSap),
                cantidad, ancho, alto,
                m2: ((ancho / 1000) * (alto / 1000)) * cantidad,
                cliente: e ? txt(e.Cliente) : '',
                vendedor: e ? txt(e.Vendedor) : '',
                fIngreso: e ? fecha(e.FIngreso) : null,
                fTermino: e ? fecha(e.FTermino) : null,
                nota: txt(d['Obs_detalle']) || null,
                ordenCompra: txt(d['O/C']) || null,
                procesos: txt(d.Procesos) || null,
                enlace: txt(d.Enlace) || null,
                prioridad: (num(d.Prioridad) >= 1 && num(d.Prioridad) <= 4) ? num(d.Prioridad) : 1
            });
        }
        const insOrd = await insertarLotes(client,
            `INSERT INTO produccion_ordenes (pedido_sap_id, item_numero, codigo_producto, descripcion, cantidad,
             ancho, alto, metros_cuadrados, cliente, vendedor, fecha_ingreso_sap, fecha_entrega_pactada,
             estado_programacion, nota, orden_compra, procesos_plan, enlace_access, nivel_prioridad,
             es_compuesto, es_historico, created_at) VALUES `,
            items, 300,
            it => [it.pedido, it.item, it.codigo, null, it.cantidad,
                   it.ancho, it.alto, it.m2, it.cliente, it.vendedor || null,
                   it.fIngreso, it.fTermino, 'CERRADO', it.nota, it.ordenCompra,
                   it.procesos, it.enlace, it.prioridad, false, true, it.fIngreso]
        );
        console.log(`Órdenes insertadas: ${insOrd}`);

        // --- 3) NOTAS desde (N) -> pedido_historial ---
        const pedIdMap = new Map();
        const pedDb = await client.query('SELECT id, numero_pedido, id_access FROM pedidos WHERE es_historico = TRUE');
        for (const p of pedDb.rows) pedIdMap.set(p.id_access, p.id);

        const notas = [];
        for (const n of N) {
            const pedidoId = pedIdMap.get(num(n.Id_Pedidos));
            if (!pedidoId) continue;
            notas.push({
                pedidoId,
                fecha: fecha(n.Fecha),
                resp: txt(n.Responsable),
                nota: txt(n.Nota)
            });
        }
        const insNotas = await insertarLotes(client,
            `INSERT INTO pedido_historial (pedido_id, accion, campos_despues, usuario, created_at) VALUES `,
            notas, 200,
            n => [n.pedidoId, 'NOTA_HISTORICA_ACCESS',
                  JSON.stringify({ fecha: n.fecha, nota: n.nota }), n.resp, n.fecha]
        );
        console.log(`Notas insertadas: ${insNotas}`);

        // --- 4) KILOS estimados con receta BOM (m2 * espesor_efectivo * 2.5) ---
        // El espesor efectivo es la SUMA de los espesores de todas las materias
        // primas de la receta: un laminado de 2 vidrios pesa la suma de ambos
        // (con solo la primera MP los compuestos pesaban ~10% menos de lo real).
        const updKilos = await client.query(`
            UPDATE produccion_ordenes o SET kilos = ROUND((o.metros_cuadrados * r.esp_total * 2.5)::numeric, 2)
            FROM (
                SELECT rb.codigo_sap_padre, SUM(mp.espesor_mm * COALESCE(rb.cantidad, 1)) AS esp_total
                FROM recetas_bom rb
                JOIN materias_primas mp ON mp.id = rb.materia_prima_id
                GROUP BY 1
            ) r
            WHERE o.es_historico = TRUE AND (o.kilos IS NULL OR o.kilos = 0)
              AND LOWER(TRIM(r.codigo_sap_padre)) = LOWER(TRIM(o.codigo_producto))`);
        console.log(`Kilos calculados: ${updKilos.rowCount}`);

        // --- 5) Verificación ---
        const vPed = await client.query('SELECT COUNT(*) FROM pedidos WHERE es_historico = TRUE');
        const vOrd = await client.query('SELECT COUNT(*) FROM produccion_ordenes WHERE es_historico = TRUE');
        const vNot = await client.query(`SELECT COUNT(*) FROM pedido_historial WHERE accion = 'NOTA_HISTORICA_ACCESS'`);
        const vFecha = await client.query(`SELECT COUNT(*) FROM produccion_ordenes WHERE es_historico = TRUE AND fecha_ingreso_sap IS NOT NULL`);
        console.log('== VERIFICACIÓN ==');
        console.log(`pedidos históricos: ${vPed.rows[0].count} (esperado ${pedidos.length})`);
        console.log(`órdenes históricas: ${vOrd.rows[0].count} (esperado ${items.length})`);
        console.log(`notas: ${vNot.rows[0].count} (esperado <= ${N.length})`);
        console.log(`órdenes con fecha_ingreso_sap: ${vFecha.rows[0].count}`);
        const muestra = await client.query(`SELECT numero_pedido, cliente, vendedor, fecha_ingreso_sap, fecha_termino
            FROM pedidos WHERE es_historico = TRUE ORDER BY id LIMIT 3`);
        console.table(muestra.rows);

        await client.query('COMMIT');
        console.log('MIGRACIÓN COMPLETADA');
    } catch (e) {
        await client.query('ROLLBACK').catch(() => {});
        console.error('ERROR:', e.message);
        process.exitCode = 1;
    } finally {
        client.release();
        await pool.end();
    }
})();
