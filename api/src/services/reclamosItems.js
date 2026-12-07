// ============================================================
// KG y M2 de los items de reclamo/devolucion SIEMPRE desde la
// orden (mismo criterio que las mermas):
//   kg = (kilos_orden / cantidad_orden) * cantidad_devuelta
//   m2 = (m2_orden / cantidad_orden) * cantidad_devuelta
// Lo digitado a mano solo se usa cuando el item no corresponde a
// ninguna orden (o la orden no trae kilos). Motivo: habia items con
// kg inflados 10-100x por captura con unidades equivocadas, lo que
// distorsionaba los kilos de devoluciones del Power BI.
// ============================================================
const { query } = require('../config/database');

// Soporta OV simple ('110726') y OV multiple ('112371-11795', 'OV 110809')
const numerosDeOrden = (numeroOrden) =>
    String(numeroOrden || '').replace(/[^0-9]+/g, ' ').trim().split(/\s+/).filter(Boolean);

// Recalcula kg/m2 (y completa ancho/alto) de los items que matcheen una orden.
// Devuelve el MISMO arreglo de items, mutado.
async function recalcularItemsDesdeOrden(numeroOrden, items) {
    if (!Array.isArray(items) || !items.length) return items;
    const nums = numerosDeOrden(numeroOrden);
    if (!nums.length) return items;
    try {
        const r = await query(
            `SELECT item_numero, cantidad, kilos, metros_cuadrados, ancho, alto
             FROM produccion_ordenes WHERE pedido_sap_id = ANY($1)`, [nums]);
        const map = new Map();
        for (const o of r.rows) {
            const k = String(o.item_numero);
            if (!map.has(k)) map.set(k, o);
        }
        for (const it of items) {
            const o = map.get(String(it.item == null ? '' : it.item).trim());
            if (!o || !(Number(o.cantidad) > 0)) continue;
            const cant = Number(it.cantidad) || 1;
            const kgUn = (Number(o.kilos) || 0) / Number(o.cantidad);
            const m2Un = Number(o.metros_cuadrados) > 0
                ? Number(o.metros_cuadrados) / Number(o.cantidad)
                : ((Number(o.ancho) || 0) * (Number(o.alto) || 0)) / 1000000;
            if (kgUn > 0) it.kg = Math.round(kgUn * cant * 100) / 100;
            if (m2Un > 0) it.m2 = Math.round(m2Un * cant * 10000) / 10000;
            if (!it.ancho && Number(o.ancho) > 0) it.ancho = Number(o.ancho);
            if (!it.alto && Number(o.alto) > 0) it.alto = Number(o.alto);
        }
    } catch (e) { /* sin orden utilizable: quedan los valores capturados */ }
    return items;
}

module.exports = { recalcularItemsDesdeOrden, numerosDeOrden };
