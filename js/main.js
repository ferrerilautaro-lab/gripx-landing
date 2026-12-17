/* GRIPX — tienda, carrito e interacciones */
(() => {
  'use strict';

  // La configuración (precios, WhatsApp, envío) está en js/config.js
  const CONFIG = window.GRIPX_CONFIG;

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const money = (n) => '$' + Math.round(n).toLocaleString('es-AR');
  const STORE_KEY = 'gripx-cart-v2';
  const P = CONFIG.product;
  const promoEnd = new Date(P.promoUntil);
  const promoOn = () => Date.now() <= promoEnd.getTime();
  const unitPrice = () => (promoOn() ? P.promoPrice : P.listPrice);
  const discountFor = (q) => Math.floor(q / 3) * unitPrice() * CONFIG.thirdUnitOff;
  const priceFor = (q) => q * unitPrice() - discountFor(q);

  document.documentElement.classList.add('js');
  $$('[data-year]').forEach((el) => (el.textContent = new Date().getFullYear()));

  // Precios visibles en la página
  function paintPrices() {
    const on = promoOn();
    $$('[data-price="unit"]').forEach((el) => (el.textContent = money(unitPrice())));
    $$('[data-price="list"]').forEach((el) => { el.textContent = money(P.listPrice); el.hidden = !on; });
    $$('[data-price="pack3"]').forEach((el) => (el.textContent = money(priceFor(3))));
    $$('[data-price="pack3-list"]').forEach((el) => (el.textContent = money(P.listPrice * 3)));
    $$('[data-price="save3"]').forEach((el) => (el.textContent = money(P.listPrice * 3 - priceFor(3))));
    $$('[data-promo-only]').forEach((el) => (el.hidden = !on));
  }
  paintPrices();

  // Cuenta regresiva de la promo
  const cd = $('[data-countdown]');
  if (cd) {
    const tick = () => {
      const ms = promoEnd - Date.now();
      if (ms <= 0) { paintPrices(); return; }
      const d = Math.floor(ms / 864e5), h = Math.floor(ms / 36e5) % 24, m = Math.floor(ms / 6e4) % 60;
      cd.textContent = d > 0 ? `${d} d ${h} h` : `${h} h ${m} min`;
      setTimeout(tick, 30000);
    };
    tick();
  }

  // ===== Estado del carrito =====
  let qtyInCart = 0;
  try { qtyInCart = Math.max(0, Math.min(20, parseInt(localStorage.getItem(STORE_KEY), 10) || 0)); } catch {}
  const save = () => { try { localStorage.setItem(STORE_KEY, String(qtyInCart)); } catch {} };

  const els = {
    drawer: $('[data-cart]'), scrim: $('[data-cart-scrim]'), items: $('[data-cart-items]'),
    empty: $('[data-cart-empty]'), foot: $('[data-cart-foot]'), count: $('[data-cart-count]'),
    sub: $('[data-subtotal]'), disc: $('[data-discount]'), discRow: $('[data-discount-row]'),
    ship: $('[data-shipping]'), total: $('[data-total]'), upsell: $('[data-upsell]'),
    shipMsg: $('[data-ship-msg]'), shipBar: $('[data-ship-bar]'), toast: $('[data-toast]'),
    cartBtn: $('.cart-btn'),
  };

  function render() {
    const n = qtyInCart;
    els.count.textContent = n;
    els.count.classList.toggle('is-on', n > 0);
    els.cartBtn.setAttribute('aria-label', n ? `Abrir carrito, ${n} ${n === 1 ? 'soporte' : 'soportes'}` : 'Abrir carrito');

    els.items.innerHTML = '';
    if (n) {
      const li = document.createElement('li');
      li.className = 'cart-item';
      li.innerHTML = `
        <img src="${P.img}" alt="" width="72" height="72" loading="lazy">
        <div>
          <p class="cart-item__name">${P.name}</p>
          <p class="cart-item__unit">${promoOn() ? `<s>${money(P.listPrice)}</s> ` : ''}${money(unitPrice())} c/u</p>
          <div class="qty" role="group" aria-label="Cantidad">
            <button type="button" data-item-qty="-1" aria-label="Restar uno">−</button>
            <output>${n}</output>
            <button type="button" data-item-qty="1" aria-label="Sumar uno">+</button>
          </div>
        </div>
        <div class="cart-item__right">
          <span class="cart-item__total">${money(n * unitPrice())}</span>
          <button type="button" class="link-btn" data-remove>Quitar</button>
        </div>`;
      els.items.appendChild(li);
    }

    const empty = n === 0;
    els.empty.hidden = !empty;
    els.foot.hidden = empty;
    if (empty) { // si se vacía, volver a la vista del carrito
      const sf = $('[data-ship-form]');
      if (sf) { sf.hidden = true; els.items.hidden = false; $('[data-checkout]').textContent = 'Finalizar compra por WhatsApp'; }
      return;
    }

    const gross = n * unitPrice();
    const disc = discountFor(n);
    const sub = gross - disc;
    const free = sub >= CONFIG.freeShippingFrom;
    const ship = free ? 0 : CONFIG.shippingCost;
    els.sub.textContent = money(gross);
    els.discRow.hidden = disc === 0;
    els.disc.textContent = '−' + money(disc);
    els.ship.textContent = free ? 'Gratis' : money(ship);
    els.total.textContent = money(sub + ship);
    els.shipBar.style.width = Math.min(100, (sub / CONFIG.freeShippingFrom) * 100) + '%';
    els.shipMsg.innerHTML = free
      ? '<b>Tenés envío gratis</b> a todo el país.'
      : `Te faltan <b>${money(CONFIG.freeShippingFrom - sub)}</b> para el envío gratis.`;
    const toThird = 3 - (n % 3);
    els.upsell.hidden = toThird === 3;
    els.upsell.innerHTML = toThird === 1
      ? `Sumá 1 más y el 3ro te sale <b>${money(unitPrice() * (1 - CONFIG.thirdUnitOff))}</b>. <button type="button" class="link-btn" data-item-qty="1">Agregar</button>`
      : `Llevando 3, el 3ro sale a mitad de precio. <button type="button" class="link-btn" data-item-qty="2">Completar el pack</button>`;
  }

  function add(qty = 1) {
    qtyInCart = Math.min(20, qtyInCart + qty);
    save(); render();
    els.cartBtn.classList.remove('bump'); void els.cartBtn.offsetWidth; els.cartBtn.classList.add('bump');
    toast(qty > 1 ? `${qty} soportes GRIPX en el carrito` : 'Soporte GRIPX en el carrito');
  }
  function setQty(q) {
    qtyInCart = Math.max(0, Math.min(20, q));
    save(); render();
  }

  let toastTimer;
  function toast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove('is-on'), 2600);
  }

  // ===== Drawer =====
  let lastFocus = null;
  function openCart() {
    lastFocus = document.activeElement;
    els.scrim.hidden = false;
    els.drawer.inert = false;
    els.drawer.setAttribute('aria-hidden', 'false');
    requestAnimationFrame(() => { els.scrim.classList.add('is-open'); els.drawer.classList.add('is-open'); });
    document.body.style.overflow = 'hidden';
    setTimeout(() => $('[data-cart-close]').focus(), 60);
  }
  function closeCart() {
    els.scrim.classList.remove('is-open');
    els.drawer.classList.remove('is-open');
    els.drawer.setAttribute('aria-hidden', 'true');
    els.drawer.inert = true;
    document.body.style.overflow = '';
    setTimeout(() => (els.scrim.hidden = true), 350);
    lastFocus && lastFocus.focus();
  }
  const isOpen = () => els.drawer.classList.contains('is-open');

  $$('[data-cart-open]').forEach((b) => b.addEventListener('click', openCart));
  $('[data-cart-close]').addEventListener('click', closeCart);
  els.scrim.addEventListener('click', closeCart);
  document.addEventListener('keydown', (e) => {
    if (!isOpen()) return;
    if (e.key === 'Escape') closeCart();
    if (e.key === 'Tab') { // foco atrapado dentro del carrito
      const f = $$('button, [href], input', els.drawer).filter((x) => !x.closest('[hidden]'));
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  els.drawer.addEventListener('click', (e) => {
    const q = e.target.closest('[data-item-qty]');
    const r = e.target.closest('[data-remove]');
    if (q) setQty(qtyInCart + Number(q.dataset.itemQty));
    if (r) { setQty(0); toast('Soporte quitado del carrito'); }
  });

  // ===== Formulario de compra del hero =====
  const form = $('[data-buy-form]');
  const qtyOut = $('[data-qty-value]');
  const radios = $$('input[name="variant"]', form);
  let heroQty = 1;
  const setHero = (q) => {
    heroQty = Math.max(1, Math.min(20, q));
    qtyOut.textContent = heroQty;
    radios.forEach((r) => (r.checked = r.value === (heroQty >= 3 ? 'pack3' : 'single')));
  };
  radios.forEach((r) => r.addEventListener('change', () => setHero(r.value === 'pack3' ? 3 : 1)));
  $$('[data-qty]', form).forEach((b) => b.addEventListener('click', () => setHero(heroQty + Number(b.dataset.qty))));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    add(heroQty);
    setHero(1);
    setTimeout(openCart, 350);
  });
  $$('[data-quick-add]').forEach((b) => b.addEventListener('click', () => {
    add(Number(b.dataset.quickAdd) || 1);
    if (!isOpen()) setTimeout(openCart, 350);
  }));

  // ===== Checkout: datos de envío → WhatsApp con código de pedido =====
  const shipForm = $('[data-ship-form]');
  const checkoutBtn = $('[data-checkout]');
  const shipErr = $('[data-ship-error]');
  const CUST_KEY = 'gripx-cliente-v1';
  try { // recordar los datos de este dispositivo
    const saved = JSON.parse(localStorage.getItem(CUST_KEY) || '{}');
    Object.entries(saved).forEach(([k, v]) => { const f = shipForm.elements[k]; if (f && f.type !== 'radio') f.value = v; });
  } catch {}
  const showShip = (on) => {
    shipForm.hidden = !on;
    els.items.hidden = on;
    checkoutBtn.textContent = on ? 'Enviar pedido por WhatsApp' : 'Finalizar compra por WhatsApp';
    if (on) setTimeout(() => shipForm.elements.n.focus(), 50);
  };
  $('[data-ship-back]').addEventListener('click', () => showShip(false));
  const newId = () => {
    const d = new Date(), p = (n) => String(n).padStart(2, '0');
    const r = Math.random().toString(36).slice(2, 6).toUpperCase();
    return `GPX-${String(d.getFullYear()).slice(2)}${p(d.getMonth() + 1)}${p(d.getDate())}-${r}`;
  };
  checkoutBtn.addEventListener('click', () => {
    if (shipForm.hidden) return showShip(true);
    // validación
    const f = shipForm.elements;
    const bad = ['n', 'tel', 'dni', 'dir', 'cp', 'loc', 'prov'].find((k) => !f[k].value.trim());
    shipErr.textContent = '';
    if (bad) { shipErr.textContent = 'Completá los campos marcados para poder despachar.'; f[bad].focus(); f[bad].setAttribute('aria-invalid', 'true'); return; }
    if (f.tel.value.replace(/\D/g, '').length < 8) { shipErr.textContent = 'Revisá el celular: poné el código de área y el número.'; f.tel.focus(); return; }
    if (!/^[A-Za-z]?\d{4}[A-Za-z]{0,3}$/.test(f.cp.value.trim().replace(/\s/g, ''))) { shipErr.textContent = 'El código postal tiene 4 números (por ejemplo 7400).'; f.cp.focus(); return; }
    $$('[aria-invalid]', shipForm).forEach((x) => x.removeAttribute('aria-invalid'));

    const data = {}; ['n', 'tel', 'dni', 'dir', 'dep', 'cp', 'loc', 'prov', 'nota'].forEach((k) => (data[k] = f[k].value.trim()));
    data.pago = f.pago.value;
    try { localStorage.setItem(CUST_KEY, JSON.stringify(data)); } catch {}

    const q = window.GRIPX_PRICE.quote(qtyInCart);
    const order = { id: newId(), t: Date.now(), q: qtyInCart, tot: q.total, ...data };
    const lines = [
      `Hola GRIPX! Quiero hacer este pedido (${order.id}):`,
      `• ${q.qty} × ${P.name} — ${money(q.unit)} c/u`,
      q.discount ? `• 3ra unidad al 50%: −${money(q.discount)}` : null,
      `• Envío: ${q.shipping ? money(q.shipping) : 'gratis'}`,
      `Total: ${money(q.total)} · Pago: ${data.pago}`,
      '',
      'Enviar a:',
      `${data.n} · DNI ${data.dni}`,
      `${data.dir}${data.dep ? ', ' + data.dep : ''}`,
      `${data.loc}, ${data.prov} (CP ${data.cp})`,
      `Cel: ${data.tel}`,
      data.nota ? `Nota: ${data.nota}` : null,
      '',
      `Código de pedido (no lo borres): ${window.GRIPX_CODE.encode(order)}`,
    ].filter((l) => l !== null);
    window.open(`https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(lines.join('\n'))}`, '_blank', 'noopener');
    toast('Abrimos WhatsApp con tu pedido');
  });

  // ===== Calculadora de metros a ciegas =====
  const speed = $('[data-speed]');
  if (speed) {
    const out = $('[data-speed-out]'), meters = $('[data-meters]'), car = $('[data-car]');
    const min = +speed.min, max = +speed.max;
    let shown = 33, raf;
    const update = () => {
      const v = +speed.value;
      const target = Math.round((v / 3.6) * 2);
      const pct = (v - min) / (max - min);
      out.textContent = v;
      speed.style.setProperty('--fill', pct * 100 + '%');
      car.style.setProperty('--pos', pct);
      cancelAnimationFrame(raf);
      const tick = () => { // conteo suave hacia el nuevo valor
        shown += (target - shown) * 0.25;
        if (Math.abs(target - shown) < 0.5) shown = target;
        meters.textContent = Math.round(shown);
        if (shown !== target) raf = requestAnimationFrame(tick);
      };
      tick();
    };
    speed.addEventListener('input', update);
    update();
  }

  // ===== Tabs de usos (patrón ARIA con flechas) =====
  $$('[data-tabs]').forEach((wrap) => {
    const tabs = $$('[role="tab"]', wrap);
    const select = (t, focus) => {
      tabs.forEach((x) => {
        const on = x === t;
        x.setAttribute('aria-selected', on);
        x.tabIndex = on ? 0 : -1;
        document.getElementById(x.getAttribute('aria-controls')).hidden = !on;
      });
      if (focus) t.focus();
    };
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => select(t));
      t.addEventListener('keydown', (e) => {
        const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (d) { e.preventDefault(); select(tabs[(i + d + tabs.length) % tabs.length], true); }
      });
    });
  });

  // ===== Tipo de superficie =====
  const surf = $('[data-surface]');
  if (surf) {
    const btns = $$('[data-surface-btn]', surf);
    btns.forEach((b) => b.addEventListener('click', () => {
      btns.forEach((x) => x.setAttribute('aria-checked', x === b));
      $$('[data-surface-panel]').forEach((p) => (p.hidden = p.dataset.surfacePanel !== b.dataset.surfaceBtn));
    }));
  }

  // Si el visor 3D no carga (sin WebGL o CDN bloqueado), mostrar la foto
  setTimeout(() => {
    if (window.__gripx3d) return;
    const st = $('[data-stage]');
    if (!st) return;
    $('[data-viewer]', st).hidden = true;
    $('.stage__fallback', st).hidden = false;
    $('.stage__ui', st).hidden = true;
  }, 6000);

  render();
})();
