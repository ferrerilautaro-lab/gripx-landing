/* GRIPX — configuración compartida por la tienda y el panel de staff */
window.GRIPX_CONFIG = {
  whatsapp: '5492284000000',          // número de WhatsApp de ventas (cód. país + 9 + área, sin 0 ni 15)
  freeShippingFrom: 25000,            // envío gratis desde este subtotal
  shippingCost: 6500,                 // costo de envío por debajo del umbral
  product: {
    name: 'GRIPX · Soporte magnético',
    img: 'assets/img/producto-par.webp',
    listPrice: 15000,                 // precio normal
    promoPrice: 11500,                // precio de la promo de Navidad
    promoUntil: '2027-01-02T23:59:59-03:00',
  },
  thirdUnitOff: 0.5,                  // cada 3ra unidad con 50% de descuento
};

/* Cálculo de precios: lo usan la tienda y el panel para que siempre coincidan */
window.GRIPX_PRICE = (() => {
  const C = window.GRIPX_CONFIG;
  const promoOn = (at = Date.now()) => at <= new Date(C.product.promoUntil).getTime();
  const unit = (at) => (promoOn(at) ? C.product.promoPrice : C.product.listPrice);
  const discount = (q, at) => Math.floor(q / 3) * unit(at) * C.thirdUnitOff;
  const quote = (q, at) => {
    const gross = q * unit(at), disc = discount(q, at), sub = gross - disc;
    const ship = q === 0 || sub >= C.freeShippingFrom ? 0 : C.shippingCost;
    return { qty: q, unit: unit(at), gross, discount: disc, subtotal: sub, shipping: ship, total: sub + ship };
  };
  const money = (n) => '$' + Math.round(n).toLocaleString('es-AR');
  return { promoOn, unit, discount, quote, money };
})();

/* Código de pedido: viaja dentro del mensaje de WhatsApp para importarlo en el panel sin base de datos */
window.GRIPX_CODE = {
  encode(obj) {
    const bytes = new TextEncoder().encode(JSON.stringify(obj));
    let bin = '';
    bytes.forEach((b) => (bin += String.fromCharCode(b)));
    return 'GPX1.' + btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  },
  decode(text) {
    const m = String(text).match(/GPX1\.([A-Za-z0-9_-]+)/);
    if (!m) return null;
    const b64 = m[1].replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64 + '==='.slice((b64.length + 3) % 4));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  },
};
