const express = require('express');
const router = express.Router();
const config = require('../services/produccionConfig');
const { query } = require('../config/database');
const configTurnos = require('../services/configTurnos');
const configVentanas = require('../services/configVentanas');
const catalogos = require('../services/produccionCatalogos');
const procesosCarroceria = require('../services/procesosCarroceria');
const { requireAnyPerm, requireAdmin } = require('../middleware/permisos');
const { asyncHandler } = require('../middleware/asyncHandler');
const { parseExcelSimple, findCol } = require('../utils/excelUtils');

const MOD = 'prod_config';
// Lectura y escritura separadas: el permiso base (ver) ya no habilita todo
const canView   = requireAnyPerm(MOD);
const canCreate = requireAnyPerm(`${MOD}.agregar`);
const canUpdate = requireAnyPerm(`${MOD}.editar`);
const canDelete = requireAnyPerm(`${MOD}.eliminar`);

router.get('/api/produccion/maquinas', canView, asyncHandler(async (req, res) => { res.json(await config.getMaquinas()); }));

router.post('/api/produccion/maquinas/import', canCreate, asyncHandler(async (req, res) => {
    if (!Array.isArray(req.body.maquinas) || req.body.maquinas.length === 0) return res.status(400).json({ error: 'No hay máquinas para importar' });
    res.json(await config.importarMaquinas(req.body.maquinas));
}));

router.post('/api/produccion/maquinas', canCreate, asyncHandler(async (req, res) => {
    if (!req.body.nombre || !req.body.codigo) return res.status(400).json({ error: 'Nombre y código requeridos' });
    res.status(201).json(await config.crearMaquina(req.body));
}));

router.put('/api/produccion/maquinas/:id', canUpdate, asyncHandler(async (req, res) => {
    await config.editarMaquina(Number(req.params.id), req.body);
    res.json({ ok: true });
}));

router.delete('/api/produccion/maquinas/:id', canDelete, asyncHandler(async (req, res) => {
    await config.eliminarMaquina(Number(req.params.id));
    res.json({ ok: true });
}));

router.delete('/api/produccion/codigos/all', canDelete, requireAdmin, asyncHandler(async (req, res) => {
    res.json({ ok: true, eliminados: await config.eliminarTodosCodigos() });
}));

router.post('/api/produccion/codigos/preview', canView, asyncHandler(async (req, res) => {
    if (!req.body.excel_data) return res.status(400).json({ error: 'Datos del archivo requeridos' });
    const rows = parseExcelSimple(req.body.excel_data);
    if (!rows.length) return res.status(400).json({ error: 'Archivo vacio' });
    res.json(config.previewCodigos(rows));
}));

router.post('/api/produccion/codigos/importar', canCreate, asyncHandler(async (req, res) => {
    if (!req.body.excel_data) return res.status(400).json({ error: 'Datos del archivo requeridos' });
    const rows = parseExcelSimple(req.body.excel_data);
    if (!rows.length) return res.status(400).json({ error: 'Archivo vacio' });
    res.json(await config.importarCodigos(rows));
}));

router.get('/api/produccion/codigos', canView, asyncHandler(async (req, res) => {
    res.json(await config.getCodigos(req.query.search || '', parseInt(req.query.limit) || 0));
}));

router.post('/api/produccion/codigos', canCreate, asyncHandler(async (req, res) => {
    if (!req.body.codigo) return res.status(400).json({ error: 'Codigo requerido' });
    res.status(201).json(await config.crearCodigo(req.body));
}));

router.put('/api/produccion/codigos/:id', canUpdate, asyncHandler(async (req, res) => {
    const result = await config.editarCodigo(Number(req.params.id), req.body);
    if (!result) return res.status(404).json({ error: 'Codigo no encontrado' });
    res.json(result);
}));

router.delete('/api/produccion/codigos/:id', canDelete, asyncHandler(async (req, res) => {
    await config.eliminarCodigo(Number(req.params.id));
    res.json({ ok: true });
}));

router.get('/api/produccion/estaciones', canView, asyncHandler(async (req, res) => { res.json(await config.getEstaciones()); }));

// EXCEPCIONES DE CAPACIDAD (mantención / fallas): cap puntual por estación+fecha.
router.get('/api/produccion/excepciones', canView, asyncHandler(async (req, res) => {
    const hoy = new Date().toISOString().split('T')[0];
    res.json(await config.getExcepciones(req.query.inicio || hoy, req.query.fin || hoy));
}));
router.post('/api/produccion/excepciones', canCreate, asyncHandler(async (req, res) => {
    const { estacion_id, fecha } = req.body;
    if (!estacion_id || !fecha) return res.status(400).json({ error: 'estacion_id y fecha requeridos' });
    res.status(201).json(await config.guardarExcepcion(req.body));
}));
router.delete('/api/produccion/excepciones/:id', canDelete, asyncHandler(async (req, res) => {
    res.json(await config.eliminarExcepcion(Number(req.params.id)));
}));

router.post('/api/produccion/estaciones', canCreate, asyncHandler(async (req, res) => {
    if (!req.body.nombre_estacion || !req.body.orden_secuencia_defecto) return res.status(400).json({ error: 'Nombre y orden requeridos' });
    res.json(await config.crearEstacion(req.body));
}));

router.put('/api/produccion/estaciones/:id', canUpdate, asyncHandler(async (req, res) => {
    const result = await config.editarEstacion(Number(req.params.id), req.body);
    res.json(result || { error: 'No encontrado' });
}));

router.delete('/api/produccion/estaciones/:id', canDelete, asyncHandler(async (req, res) => {
    await config.eliminarEstacion(Number(req.params.id));
    res.json({ ok: true });
}));

router.get('/api/produccion/familias', canView, asyncHandler(async (req, res) => { res.json(await config.getFamilias()); }));

router.post('/api/produccion/familias', canCreate, asyncHandler(async (req, res) => {
    if (!req.body.codigo_familia || !req.body.nombre_familia) return res.status(400).json({ error: 'Código y nombre requeridos' });
    res.json(await config.crearFamilia(req.body));
}));

router.put('/api/produccion/familias/:id', canUpdate, asyncHandler(async (req, res) => {
    await config.editarFamilia(Number(req.params.id), req.body);
    res.json({ ok: true });
}));

router.delete('/api/produccion/familias/:id', canDelete, asyncHandler(async (req, res) => {
    await config.eliminarFamilia(Number(req.params.id));
    res.json({ ok: true });
}));

// ---- SUBFAMILIAS: la 'familia' del catalogo de codigos es una SUBFAMILIA que
// se enlaza con la familia de configuracion (costos/estaciones) ----
router.get('/api/produccion/subfamilias', canView, asyncHandler(async (req, res) => {
    const r = await query(`
        SELECT s.id, s.nombre, s.familia_id, f.nombre_familia,
               (SELECT COUNT(*) FROM produccion_codigos pc WHERE TRIM(pc.familia) = s.nombre) AS codigos
        FROM familia_subfamilias s
        LEFT JOIN familias_producto f ON f.id = s.familia_id
        ORDER BY f.nombre_familia NULLS LAST, s.nombre`);
    res.json(r.rows);
}));

// ---- IMPORTAR DESDE ACCESS (SYSPROD): tablas exportadas a Excel/CSV ----
const accessImport = require('../services/accessImport');
const expressLib = require('express');

router.get('/api/produccion/importar-access/tablas', canView, asyncHandler(async (req, res) => {
    res.json({ tablas: accessImport.TABLAS });
}));

// Llaves ya importadas de una tabla: el frontend las usa para mostrar la
// vista previa exacta (nuevas vs ya importadas) y subir SOLO lo nuevo
router.get('/api/produccion/importar-access/llaves', canView, asyncHandler(async (req, res) => {
    const tabla = String(req.query.tabla || '').trim();
    if (!accessImport.TABLAS[tabla]) return res.status(400).json({ error: 'Tabla desconocida' });
    res.json({ llaves: await accessImport.llavesExistentes(tabla) });
}));

router.post('/api/produccion/importar-access', canCreate, expressLib.json({ limit: '500mb' }), asyncHandler(async (req, res) => {
    let tabla = String(req.body.tabla || '').trim();
    if (!tabla) tabla = accessImport.detectarTabla(req.body.archivo) || '';
    const filas = req.body.filas;
    if (!tabla) return res.status(400).json({ error: 'No se pudo detectar la tabla: selecciónala manualmente' });
    if (!Array.isArray(filas) || !filas.length) return res.status(400).json({ error: 'El archivo está vacío o no se pudo leer' });
    // Lotes: tablas enormes (02_fab_d ~640k filas) se envian por partes
    const lote = Number.isInteger(req.body.lote) ? req.body.lote : 0;
    const lotes = Number.isInteger(req.body.lotes) && req.body.lotes > 0 ? req.body.lotes : 1;
    const modo = req.body.modo === 'novedades' ? 'novedades' : 'reemplazo';
    console.log('[ACCESS] Importando', tabla, filas.length, 'filas (lote', (lote + 1) + '/' + lotes + ', ' + modo + ') desde', req.body.archivo || 'archivo');
    const r = await accessImport.importarTabla(tabla, filas, { lote, lotes, modo });
    console.log('[ACCESS] Resultado:', JSON.stringify(r));
    res.json(r);
}));

router.put('/api/produccion/subfamilias/:id', canUpdate, asyncHandler(async (req, res) => {
    const famId = req.body.familia_id ? Number(req.body.familia_id) : null;
    const nombre = req.body.nombre !== undefined ? String(req.body.nombre || '').trim() : null;
    if (famId) {
        const existe = await query('SELECT 1 FROM familias_producto WHERE id = $1', [famId]);
        if (!existe.rows.length) return res.status(400).json({ error: 'La familia no existe' });
    }
    if (nombre !== null && !nombre) return res.status(400).json({ error: 'El nombre no puede estar vacio' });
    if (nombre !== null) {
        await query('UPDATE familia_subfamilias SET familia_id = $1, nombre = $2 WHERE id = $3', [famId, nombre, Number(req.params.id)]);
    } else {
        await query('UPDATE familia_subfamilias SET familia_id = $1 WHERE id = $2', [famId, Number(req.params.id)]);
    }
    res.json({ ok: true });
}));

router.post('/api/produccion/subfamilias', canCreate, asyncHandler(async (req, res) => {
    const nombre = String(req.body.nombre || '').trim();
    if (!nombre) return res.status(400).json({ error: 'El nombre es obligatorio' });
    const famId = req.body.familia_id ? Number(req.body.familia_id) : null;
    const r = await query(
        'INSERT INTO familia_subfamilias (familia_id, nombre) VALUES ($1, $2) RETURNING id', [famId, nombre]);
    res.json({ ok: true, id: r.rows[0].id });
}));

router.delete('/api/produccion/subfamilias/:id', canDelete, asyncHandler(async (req, res) => {
    await query('DELETE FROM familia_subfamilias WHERE id = $1', [Number(req.params.id)]);
    res.json({ ok: true });
}));

router.get('/api/produccion/materias-primas', canView, asyncHandler(async (req, res) => { res.json(await catalogos.getMateriasPrimas()); }));

router.get('/api/produccion/materias-primas/template', canView, (req, res) => {
    const XLSX = require('xlsx');
    const headers = [
        'Codigo MP', 'Nombre', 'Espesor (mm)',
        'Costo Nacional ($/m2)', 'Hojas por paquete', 'Ancho', 'Alto', 'Paquetes por camion',
        'Costo Importado ($/m2)', 'Hojas por paquete', 'Ancho', 'Alto', 'Paquetes por contenedor',
        'CPM', 'MPA (%)', 'Observacion'
    ];
    const example = ['1017', 'Laminado', 6, 13369, 29, 3600, 2500, 12, 0, 0, 0, 0, 0, 150, 2.5, '3600 x 2500 - Lirquen'];
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([headers, example]);
    ws['!cols'] = headers.map(() => ({ wch: 20 }));
    XLSX.utils.book_append_sheet(wb, ws, 'Materias Primas');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    res.setHeader('Content-Disposition', 'attachment; filename="plantilla_materias_primas.xlsx"');
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.send(buf);
});

router.post('/api/produccion/materias-primas/import', canCreate, asyncHandler(async (req, res) => {
    const rows = req.body.rows || [];
    if (!rows.length) return res.status(400).json({ error: 'Sin datos' });
    const resultados = { importados: 0, errores: [] };
    for (let i = 0; i < rows.length; i++) {
        try {
            const r = rows[i];
            const codigo = String(findCol(r, ['Codigo MP', 'Codigo', 'CodigoMP', 'ItemCode']) || '').trim();
            const nombre = String(findCol(r, ['Nombre', 'Name', 'Descripcion']) || '').trim();
            if (!codigo || !nombre) { resultados.errores.push({ fila: i + 1, error: 'Sin codigo o nombre' }); continue; }
            const data = {
                codigo_mp: codigo, nombre,
                espesor_mm: parseFloat(findCol(r, ['Espesor', 'Espesor (mm)', 'EspesorMM']) || 0) || 0,
                costo_unitario_mp: parseFloat(findCol(r, ['Costo Nacional ($/m2)', 'Costo Nac', 'CostoNac', 'Costo Unitario']) || 0) || 0,
                hojas_por_paquete_nal: parseInt(findCol(r, ['Hojas por paquete Nac', 'Hojas Pqt Nac', 'HojasNac']) || 0) || 0,
                ancho_nal: parseFloat(findCol(r, ['Ancho Nac', 'AnchoNac', 'Ancho']) || 0) || 0,
                alto_nal: parseFloat(findCol(r, ['Alto Nac', 'AltoNac', 'Alto']) || 0) || 0,
                paquetes_por_camion: parseInt(findCol(r, ['Paquetes por camion', 'Pqt Camion', 'PaqCamion']) || 0) || 0,
                costo_unitario_importado: parseFloat(findCol(r, ['Costo Importado ($/m2)', 'Costo Imp', 'CostoImp']) || 0) || 0,
                hojas_por_paquete_imp: parseInt(findCol(r, ['Hojas por paquete Imp', 'Hojas Pqt Imp', 'HojasImp']) || 0) || 0,
                ancho_imp: parseFloat(findCol(r, ['Ancho Imp', 'AnchoImp']) || 0) || 0,
                alto_imp: parseFloat(findCol(r, ['Alto Imp', 'AltoImp']) || 0) || 0,
                paquetes_por_contenedor: parseInt(findCol(r, ['Paquetes por contenedor', 'Pqt Contenedor', 'PaqContenedor']) || 0) || 0,
                consumo_promedio_mensual: parseInt(findCol(r, ['CPM', 'Consumo Promedio Mensual', 'Consumo Mensual', 'ConsumoMensual']) || 0) || 0,
                observacion: String(findCol(r, ['Observacion', 'Observacion', 'Nota']) || '').trim(),
                mpa: parseFloat(findCol(r, ['MPA', 'Merma', 'Merma Promedio', 'Merma Aprovechamiento']) || 0) || 0
            };
            await catalogos.crearMateriaPrima(data);
            resultados.importados++;
        } catch (e) { resultados.errores.push({ fila: i + 1, error: e.message }); }
    }
    res.json({ ok: true, ...resultados });
}));

router.post('/api/produccion/materias-primas', canCreate, asyncHandler(async (req, res) => {
    if (!req.body.codigo_mp || !req.body.nombre) return res.status(400).json({ error: 'Código y nombre requeridos' });
    res.json(await catalogos.crearMateriaPrima(req.body));
}));

router.put('/api/produccion/materias-primas/:id', canUpdate, asyncHandler(async (req, res) => {
    const result = await catalogos.editarMateriaPrima(Number(req.params.id), req.body);
    res.json(result || { error: 'No encontrado' });
}));

router.delete('/api/produccion/materias-primas/:id', canDelete, asyncHandler(async (req, res) => {
    await catalogos.eliminarMateriaPrima(Number(req.params.id));
    res.json({ ok: true });
}));

// ═══════════════════════════════════════════════════════
// PROCESOS CARROCERIA (Mapeo codigo_sap -> estaciones)
// ═══════════════════════════════════════════════════════

router.get('/api/produccion/procesos-carroceria', canView, asyncHandler(async (req, res) => { res.json(await procesosCarroceria.getAll()); }));

router.get('/api/produccion/procesos-carroceria/count', canView, asyncHandler(async (req, res) => { res.json({ count: await procesosCarroceria.count() }); }));

router.get('/api/produccion/procesos-carroceria/sap/:codigo', canView, asyncHandler(async (req, res) => {
    const r = await procesosCarroceria.getByCodigoSap(req.params.codigo);
    if (!r) return res.status(404).json({ error: 'No encontrado' });
    res.json(r);
}));

router.post('/api/produccion/procesos-carroceria', canCreate, asyncHandler(async (req, res) => {
    const r = await procesosCarroceria.upsert(req.body);
    res.status(201).json(r);
}));

router.put('/api/produccion/procesos-carroceria/:id', canUpdate, asyncHandler(async (req, res) => {
    const r = await procesosCarroceria.upsert(req.body);
    res.json(r);
}));

router.delete('/api/produccion/procesos-carroceria/:id', canDelete, asyncHandler(async (req, res) => {
    const ok = await procesosCarroceria.remove(Number(req.params.id));
    if (!ok) return res.status(404).json({ error: 'No encontrado' });
    res.json({ ok: true });
}));

// Borrado masivo destructivo: ademas del permiso de eliminar, solo administradores
router.delete('/api/produccion/procesos-carroceria/all/all', canDelete, requireAdmin, asyncHandler(async (req, res) => {
    const eliminados = await procesosCarroceria.removeAll();
    res.json({ ok: true, eliminados });
}));

router.post('/api/produccion/procesos-carroceria/importar', canCreate, asyncHandler(async (req, res) => {
    const { filas } = req.body;
    if (!Array.isArray(filas) || filas.length === 0) {
        return res.status(400).json({ error: 'Lista de filas vacía' });
    }
    const r = await procesosCarroceria.importarMasivo(filas);
    res.json(r);
}));

// ===== Ventanas rígidas por prioridad (Configuración → Ventanas) =====
// Reglas de días hábiles que usa el motor para programar (incluye la excepción
// por grupo, ej: Express de Carroceros).
router.get('/api/produccion/ventanas', canView, asyncHandler(async (req, res) => {
    res.json(await configVentanas.getConfigVentanas());
}));
router.post('/api/produccion/ventanas', canCreate, asyncHandler(async (req, res) => {
    res.status(201).json(await configVentanas.crearRegla(req.body || {}));
}));
router.put('/api/produccion/ventanas/:id', canUpdate, asyncHandler(async (req, res) => {
    const regla = await configVentanas.actualizarRegla(Number(req.params.id), req.body || {});
    if (!regla) return res.status(404).json({ error: 'Regla no encontrada' });
    res.json(regla);
}));
router.delete('/api/produccion/ventanas/:id', canDelete, asyncHandler(async (req, res) => {
    res.json(await configVentanas.eliminarRegla(Number(req.params.id)));
}));

// ===== Reparto de capacidad por TURNO (Configuración → Turnos) =====
// pct_dia = % de la capacidad diaria que va al turno DÍA (el resto al NOCHE).
// Con la barra se puede pasar de 50/50 a 60/40 o lo que convenga.
router.get('/api/produccion/turnos', canView, asyncHandler(async (req, res) => {
    res.json(await configTurnos.getConfigTurnos());
}));

router.put('/api/produccion/turnos', canUpdate, asyncHandler(async (req, res) => {
    res.json(await configTurnos.setConfigTurnos(req.body.pct_dia));
}));

module.exports = router;
