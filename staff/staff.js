/* GRIPX Staff — pedidos, etiquetas y mensajes de WhatsApp sin base de datos.
   Todo se guarda en el localStorage de este navegador; el respaldo se exporta como JSON. */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const C = window.GRIPX_CONFIG;
  const PRICE = window.GRIPX_PRICE;
  const money = PRICE.money;

  const KEY_ORDERS = 'gripx-staff-orders-v1';
  const KEY_SET = 'gripx-staff-settings-v1';
  const KEY_PIN = 'gripx-staff-pin-v1';
  const KEY_BACKUP = 'gripx-staff-last-backup';
  const DEFAULT_PIN = '1234';        // se pide cambiarlo en el primer ingreso

  const ESTADOS = [
    { id: 'pendiente', label: 'Esperando pago' },
    { id: 'pagado', label: 'Pagado' },
    { id: 'etiqueta', label: 'Etiqueta lista' },
    { id: 'despachado', label: 'Despachado' },
    { id: 'entregado', label: 'Entregado' },
    { id: 'cancelado', label: 'Cancelado' },
  ];
  const estadoLabel = (id) => (ESTADOS.find((e) => e.id === id) || ESTADOS[0]).label;
  const CONFIRMADOS = ['pagado', 'etiqueta', 'despachado', 'entregado'];

  // ---------- Almacenamiento ----------
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const store = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  let orders = load(KEY_ORDERS, []);
  let settings = Object.assign({
    rNombre: 'GRIPX Argentina', rTel: '', rDoc: '', rDir: '', rLoc: '', rCp: '',
    alias: '', cbu: '', banco: '', titular: '', trackUrl: '', labelFmt: 'thermal',
  }, load(KEY_SET, {}));
  const saveOrders = () => store(KEY_ORDERS, orders);

  // ---------- Utilidades ----------
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtDate = (t) => new Date(t).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit' }) + ' ' +
    new Date(t).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
  const firstName = (n) => String(n || '').trim().split(/\s+/)[0] || '';
  // Celular argentino → formato wa.me (54 9 + área + número)
  function waPhone(raw) {
    let d = String(raw || '').replace(/\D/g, '');
    if (d.startsWith('00')) d = d.slice(2);
    if (d.startsWith('54')) d = d.slice(2);
    if (d.startsWith('9')) d = d.slice(1);
    if (d.startsWith('0')) d = d.slice(1);
    if (d.length === 12) { // área + 15 + número → quitar el 15
      for (const a of [2, 3, 4]) if (d.slice(a, a + 2) === '15') { d = d.slice(0, a) + d.slice(a + 2); break; }
    }
    return d.length === 10 ? '549' + d : null;
  }
  async function hash(pin) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('gripx:' + pin));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  let toastT;
  function toast(msg) {
    const t = $('[data-toast]');
    t.textContent = msg; t.classList.add('is-on');
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('is-on'), 2800);
  }
  function download(name, text, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // ---------- Acceso con PIN ----------
  // Ojo: es una traba para que nadie mire por encima del hombro. Los datos viven solo en este navegador.
  const lockEl = $('[data-lock]'), appEl = $('[data-app]');
  async function unlock(pin) {
    const saved = localStorage.getItem(KEY_PIN);
    const ok = saved ? (await hash(pin)) === saved : pin === DEFAULT_PIN;
    if (!ok) return false;
    sessionStorage.setItem('gripx-staff-open', '1');
    lockEl.hidden = true; appEl.hidden = false;
    render();
    if (!saved) { toast('Elegí un PIN propio en Ajustes'); openSettings(); }
    return true;
  }
  $('[data-lock-form]').addEventListener('submit', async (e) => {
    e.preventDefault();
    const inp = $('#pin');
    if (!(await unlock(inp.value))) { $('[data-lock-err]').textContent = 'PIN incorrecto.'; inp.select(); }
  });
  $('[data-lock-now]').addEventListener('click', () => {
    sessionStorage.removeItem('gripx-staff-open'); location.reload();
  });
  if (sessionStorage.getItem('gripx-staff-open')) { lockEl.hidden = true; appEl.hidden = false; }
  else setTimeout(() => $('#pin').focus(), 50);

  // ---------- Lista de pedidos ----------
  let filter = 'activos', query = '';
  const selected = new Set();
  const listEl = $('[data-orders]');

  function visibleOrders() {
    const q = query.toLowerCase();
    return orders
      .filter((o) => filter === 'todos' ? true
        : filter === 'activos' ? !['entregado', 'cancelado'].includes(o.estado)
        : o.estado === filter)
      .filter((o) => !q || [o.id, o.n, o.loc, o.prov, o.tel, o.tracking, o.cp].join(' ').toLowerCase().includes(q))
      .sort((a, b) => b.t - a.t);
  }

  function renderFilters() {
    const count = (f) => orders.filter((o) => f === 'activos' ? !['entregado', 'cancelado'].includes(o.estado) : f === 'todos' || o.estado === f).length;
    const items = [{ id: 'activos', label: 'En curso' }, ...ESTADOS, { id: 'todos', label: 'Todos' }];
    $('[data-filters]').innerHTML = items.map((f) =>
      `<button role="tab" type="button" data-filter="${f.id}" aria-selected="${filter === f.id}" class="pill pill--${f.id}">${f.label} <b>${count(f.id)}</b></button>`).join('');
    const conf = orders.filter((o) => CONFIRMADOS.includes(o.estado));
    const units = conf.reduce((a, o) => a + Number(o.q || 0), 0);
    $('[data-kpi-units]').textContent = units;
    $('[data-kpi-units-label]').textContent = units === 1 ? ' soporte vendido' : ' soportes vendidos';
    $('[data-kpi-money]').textContent = money(conf.reduce((a, o) => a + Number(o.tot || 0), 0));
  }

  function render() {
    renderFilters();
    const list = visibleOrders();
    $('[data-empty]').hidden = orders.length > 0;
    listEl.innerHTML = list.map((o) => {
      const phone = waPhone(o.tel);
      return `
      <li class="order order--${o.estado}" data-id="${esc(o.id)}">
        <label class="order__check"><input type="checkbox" data-select ${selected.has(o.id) ? 'checked' : ''} aria-label="Seleccionar ${esc(o.id)}"></label>
        <div class="order__main">
          <p class="order__top"><b>${esc(o.n)}</b> <span class="muted">${esc(o.id)} · ${fmtDate(o.t)}</span></p>
          <p class="order__addr">${esc(o.dir)}${o.dep ? ', ' + esc(o.dep) : ''} · ${esc(o.loc)}, ${esc(o.prov)} <span class="cp">CP ${esc(o.cp)}</span></p>
          ${o.tracking ? `<p class="order__track">${esc(o.carrier || 'Envío')} · ${esc(o.tracking)}</p>` : ''}
          ${o.interna ? `<p class="order__note">${esc(o.interna)}</p>` : ''}
        </div>
        <div class="order__qty"><b>${o.q}</b> u.<br><span>${money(o.tot)}</span><br><span class="muted">${esc(o.pago)}</span></div>
        <div class="order__state">
          <select data-estado aria-label="Estado de ${esc(o.id)}">
            ${ESTADOS.map((e) => `<option value="${e.id}" ${o.estado === e.id ? 'selected' : ''}>${e.label}</option>`).join('')}
          </select>
          <button class="btn btn--mini" type="button" data-next ${nextEstado(o.estado) ? '' : 'hidden'}>${nextEstado(o.estado) ? 'Pasar a ' + estadoLabel(nextEstado(o.estado)).toLowerCase() : ''}</button>
        </div>
        <div class="order__actions">
          <button class="btn btn--mini btn--wa" type="button" data-wa ${phone ? '' : 'disabled title="Revisá el celular"'}>WhatsApp</button>
          <button class="btn btn--mini" type="button" data-label>Etiqueta</button>
          <button class="btn btn--mini btn--ghost" type="button" data-edit>Editar</button>
        </div>
      </li>`;
    }).join('') || (orders.length ? '<li class="none">No hay pedidos con este filtro.</li>' : '');
    $('[data-print-selected]').disabled = selected.size === 0;
    $('[data-print-selected]').textContent = selected.size ? `Imprimir etiquetas (${selected.size})` : 'Imprimir etiquetas';
    const last = Number(localStorage.getItem(KEY_BACKUP) || 0);
    const warn = $('[data-backup-warn]');
    warn.hidden = !orders.length || Date.now() - last < 3 * 864e5;
    warn.firstChild.textContent = last ? 'Hace más de 3 días que no exportás un respaldo. ' : 'Todavía no exportaste ningún respaldo de los pedidos. ';
  }
  function nextEstado(id) {
    const flow = ['pendiente', 'pagado', 'etiqueta', 'despachado', 'entregado'];
    const i = flow.indexOf(id);
    return i >= 0 && i < flow.length - 1 ? flow[i + 1] : null;
  }
  function setEstado(o, estado) {
    if (o.estado === estado) return;
    o.estado = estado;
    (o.hist ||= []).push({ e: estado, t: Date.now() });
    saveOrders();
  }

  $('[data-filters]').addEventListener('click', (e) => {
    const b = e.target.closest('[data-filter]'); if (!b) return;
    filter = b.dataset.filter; render();
  });
  $('[data-search]').addEventListener('input', (e) => { query = e.target.value.trim(); render(); });
  $('[data-check-all]').addEventListener('change', (e) => {
    visibleOrders().forEach((o) => (e.target.checked ? selected.add(o.id) : selected.delete(o.id)));
    render();
  });

  listEl.addEventListener('change', (e) => {
    const li = e.target.closest('[data-id]'); if (!li) return;
    const o = orders.find((x) => x.id === li.dataset.id);
    if (e.target.matches('[data-select]')) { e.target.checked ? selected.add(o.id) : selected.delete(o.id); render(); }
    if (e.target.matches('[data-estado]')) { setEstado(o, e.target.value); toast(`${o.id}: ${estadoLabel(o.estado)}`); render(); }
  });
  listEl.addEventListener('click', (e) => {
    const li = e.target.closest('[data-id]'); if (!li) return;
    const o = orders.find((x) => x.id === li.dataset.id);
    if (e.target.closest('[data-next]')) {
      const n = nextEstado(o.estado);
      if (n === 'despachado' && !o.tracking) { openOrder(o, 'Cargá el n.º de seguimiento antes de despachar'); return; }
      setEstado(o, n); toast(`${o.id}: ${estadoLabel(n)}`); render();
      // al confirmar el pago o despachar, ofrecer el aviso al cliente
      if (n === 'pagado' || n === 'despachado') openWa(o, n === 'pagado' ? 'confirmado' : 'despachado');
    }
    if (e.target.closest('[data-wa]')) openWa(o);
    if (e.target.closest('[data-label]')) printLabels([o]);
    if (e.target.closest('[data-edit]')) openOrder(o);
  });

  // ---------- Importar desde WhatsApp ----------
  const dlgImport = $('[data-dlg-import]');
  let pending = null;
  $('[data-open-import]').addEventListener('click', () => {
    $('[data-import-text]').value = ''; $('[data-import-preview]').innerHTML = '';
    $('[data-import-confirm]').disabled = true; pending = null;
    dlgImport.showModal(); setTimeout(() => $('[data-import-text]').focus(), 30);
  });
  $('[data-import-text]').addEventListener('input', (e) => {
    const prev = $('[data-import-preview]');
    pending = null;
    try { pending = window.GRIPX_CODE.decode(e.target.value); } catch { pending = null; }
    if (!e.target.value.trim()) { prev.innerHTML = ''; }
    else if (!pending) {
      prev.innerHTML = '<p class="err">No encontré el código de pedido (empieza con GPX1.). Copiá el mensaje completo o cargalo como pedido manual.</p>';
    } else {
      const dup = orders.some((o) => o.id === pending.id);
      const q = PRICE.quote(Number(pending.q), pending.t);
      const totalOk = Math.round(q.total) === Math.round(pending.tot);
      prev.innerHTML = `
        <dl class="kv">
          <dt>Pedido</dt><dd>${esc(pending.id)} · ${fmtDate(pending.t)}</dd>
          <dt>Cliente</dt><dd>${esc(pending.n)} · DNI ${esc(pending.dni)} · ${esc(pending.tel)}</dd>
          <dt>Envío</dt><dd>${esc(pending.dir)}${pending.dep ? ', ' + esc(pending.dep) : ''} · ${esc(pending.loc)}, ${esc(pending.prov)} (CP ${esc(pending.cp)})</dd>
          <dt>Compra</dt><dd>${pending.q} u. · ${money(pending.tot)} · ${esc(pending.pago)}</dd>
        </dl>
        ${dup ? '<p class="err">Este pedido ya está cargado.</p>' : ''}
        ${totalOk ? '' : `<p class="warn">Ojo: el total no coincide con los precios actuales (${money(q.total)}). Revisalo antes de cobrar.</p>`}`;
      if (dup) pending = null;
    }
    $('[data-import-confirm]').disabled = !pending;
  });
  $('[data-import-confirm]').addEventListener('click', () => {
    if (!pending) return;
    const o = { carrier: '', tracking: '', interna: '', ...pending, estado: 'pendiente', hist: [{ e: 'pendiente', t: Date.now() }] };
    orders.push(o); saveOrders();
    dlgImport.close(); filter = 'activos'; render();
    toast(`Pedido ${o.id} agregado`);
    openWa(o, 'pago');
  });

  // ---------- Crear / editar ----------
  const dlgOrder = $('[data-dlg-order]'), formOrder = $('[data-order-form]');
  $('[data-estado-select]').innerHTML = ESTADOS.map((e) => `<option value="${e.id}">${e.label}</option>`).join('');
  let editing = null;
  function openOrder(o, msg) {
    editing = o || null;
    const d = new Date(), p = (n) => String(n).padStart(2, '0');
    const base = o || {
      id: `GPX-${String(d.getFullYear()).slice(2)}${p(d.getMonth() + 1)}${p(d.getDate())}-M${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
      t: Date.now(), q: 1, tot: PRICE.quote(1).total, estado: 'pendiente', pago: 'Transferencia',
    };
    $('[data-order-title]').textContent = o ? `Pedido de ${o.n}` : 'Nuevo pedido manual';
    for (const el of formOrder.elements) if (el.name) el.value = base[el.name] ?? '';
    $('[data-delete-order]').hidden = !o;
    $('[data-history]').innerHTML = (o?.hist || []).map((h) => `<li>${estadoLabel(h.e)} <span class="muted">${fmtDate(h.t)}</span></li>`).join('');
    dlgOrder.showModal();
    if (msg) { toast(msg); setTimeout(() => formOrder.elements.tracking.focus(), 50); }
  }
  // al cambiar la cantidad de un pedido nuevo, sugerir el total con los precios vigentes
  formOrder.elements.q.addEventListener('input', () => {
    if (!editing) formOrder.elements.tot.value = PRICE.quote(Number(formOrder.elements.q.value) || 0).total;
  });
  $('[data-new-order]').addEventListener('click', () => openOrder(null));
  formOrder.addEventListener('submit', (e) => {
    e.preventDefault();
    const data = {};
    for (const el of formOrder.elements) if (el.name) data[el.name] = el.value.trim();
    data.q = Number(data.q); data.tot = Number(data.tot);
    if (editing) {
      const est = data.estado; delete data.estado;
      Object.assign(editing, data);
      setEstado(editing, est);
    } else {
      orders.push({ ...data, t: Date.now(), hist: [{ e: data.estado, t: Date.now() }] });
    }
    saveOrders(); dlgOrder.close(); render();
    toast(editing ? 'Pedido guardado' : 'Pedido creado');
  });
  $('[data-delete-order]').addEventListener('click', () => {
    if (!editing) return;
    if (!confirm(`¿Eliminar el pedido ${editing.id} de ${editing.n}? No se puede deshacer (salvo desde un respaldo).`)) return;
    orders = orders.filter((o) => o !== editing); selected.delete(editing.id);
    saveOrders(); dlgOrder.close(); render(); toast('Pedido eliminado');
  });

  // ---------- Mensajes de WhatsApp ----------
  const TEMPLATES = {
    pago: { label: 'Datos de pago', text: (o) => o.pago === 'Mercado Pago'
      ? `Hola ${firstName(o.n)}! Recibimos tu pedido ${o.id}: ${o.q} soporte${o.q > 1 ? 's' : ''} GRIPX. Total: ${money(o.tot)}.\n\nAcá tenés el link de Mercado Pago para pagarlo:\n[pegá el link acá]\n\nApenas se acredite lo despachamos.`
      : `Hola ${firstName(o.n)}! Recibimos tu pedido ${o.id}: ${o.q} soporte${o.q > 1 ? 's' : ''} GRIPX. Total: ${money(o.tot)}.\n\nPara confirmarlo, transferí a:\nAlias: ${settings.alias || '—'}\nCBU/CVU: ${settings.cbu || '—'}\nTitular: ${settings.titular || '—'}\nBanco: ${settings.banco || '—'}\n\nMandanos el comprobante por acá y lo despachamos en 24 h hábiles.` },
    confirmado: { label: 'Pago recibido', text: (o) => `Listo ${firstName(o.n)}, recibimos tu pago. Tu pedido ${o.id} ya está en preparación y te avisamos apenas salga.` },
    despachado: { label: 'Despachado', text: (o) => {
      const link = settings.trackUrl && o.tracking ? '\n' + settings.trackUrl.replace('{n}', encodeURIComponent(o.tracking)) : '';
      return `${firstName(o.n)}, tu GRIPX ya está en camino.\n${o.carrier || 'Envío'} · Seguimiento: ${o.tracking || '—'}${link}\n\nCualquier cosa nos escribís por acá.`;
    } },
    entregado: { label: 'Postventa', text: (o) => `Hola ${firstName(o.n)}! ¿Llegó bien tu GRIPX? Si tenés dudas con la instalación (o el tablero es texturado y necesitás usar la placa adhesiva), escribinos y te ayudamos.` },
  };
  const dlgWa = $('[data-dlg-wa]');
  let waOrder = null, waTpl = 'pago';
  function openWa(o, tpl) {
    waOrder = o;
    waTpl = tpl || ({ pendiente: 'pago', pagado: 'confirmado', etiqueta: 'confirmado', despachado: 'despachado', entregado: 'entregado' }[o.estado] || 'pago');
    $('[data-wa-name]').textContent = firstName(o.n) || o.id;
    $('[data-wa-tabs]').innerHTML = Object.entries(TEMPLATES).map(([k, t]) =>
      `<button type="button" role="tab" data-tpl="${k}" aria-selected="${k === waTpl}">${t.label}</button>`).join('');
    fillWa();
    dlgWa.showModal();
  }
  function fillWa() {
    $('[data-wa-text]').value = TEMPLATES[waTpl].text(waOrder);
    $$('[data-tpl]').forEach((b) => b.setAttribute('aria-selected', b.dataset.tpl === waTpl));
    const missing = waTpl === 'pago' && waOrder.pago !== 'Mercado Pago' && !settings.alias && !settings.cbu;
    $('[data-wa-hint]').textContent = missing ? 'Cargá el alias o CBU en Ajustes para que salgan en el mensaje.' : waPhone(waOrder.tel) ? `Se abre el chat con +${waPhone(waOrder.tel)}.` : 'El celular no parece válido: corregilo en Editar.';
  }
  $('[data-wa-tabs]').addEventListener('click', (e) => { const b = e.target.closest('[data-tpl]'); if (b) { waTpl = b.dataset.tpl; fillWa(); } });
  $('[data-wa-send]').addEventListener('click', () => {
    const ph = waPhone(waOrder.tel);
    if (!ph) return toast('El celular no es válido');
    window.open(`https://wa.me/${ph}?text=${encodeURIComponent($('[data-wa-text]').value)}`, '_blank', 'noopener');
  });
  $('[data-wa-copy]').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('[data-wa-text]').value); toast('Mensaje copiado'); } catch { toast('No se pudo copiar'); }
  });

  // ---------- Etiquetas ----------
  function labelHtml(o) {
    const s = settings;
    return `
    <article class="label">
      <header class="label__head"><span class="label__brand">GRIP<b>X</b></span><span class="label__id">${esc(o.id)}</span></header>
      <section class="label__from">
        <h4>Remitente</h4>
        <p>${esc(s.rNombre)}${s.rDoc ? ' · ' + esc(s.rDoc) : ''}</p>
        <p>${esc(s.rDir)}${s.rLoc ? ', ' + esc(s.rLoc) : ''}${s.rCp ? ' · ' + esc(s.rCp) : ''}</p>
        ${s.rTel ? `<p>Tel. ${esc(s.rTel)}</p>` : ''}
      </section>
      <section class="label__to">
        <h4>Destinatario</h4>
        <p class="label__name">${esc(o.n)}</p>
        <p>${esc(o.dir)}${o.dep ? ', ' + esc(o.dep) : ''}</p>
        <p>${esc(o.loc)}, ${esc(o.prov)}</p>
        <p>Tel. ${esc(o.tel)}${o.dni ? ' · DNI ' + esc(o.dni) : ''}</p>
        ${o.nota ? `<p class="label__nota">${esc(o.nota)}</p>` : ''}
      </section>
      <section class="label__cp"><span>CP</span>${esc(o.cp)}</section>
      <footer class="label__foot">
        <span>Contenido: ${o.q} × soporte magnético GRIPX</span>
        <span>${o.carrier ? esc(o.carrier) : ''}${o.tracking ? ' · ' + esc(o.tracking) : ''}</span>
      </footer>
    </article>`;
  }
  function printLabels(list) {
    if (!list.length) return;
    const area = $('[data-print-area]');
    area.className = 'print-area print-area--' + settings.labelFmt;
    area.innerHTML = settings.labelFmt === 'a4'
      ? chunk(list, 4).map((g) => `<div class="sheet">${g.map(labelHtml).join('')}</div>`).join('')
      : list.map(labelHtml).join('');
    document.body.classList.add('is-printing');
    const done = () => {
      document.body.classList.remove('is-printing');
      // los pagados pasan a "Etiqueta lista"
      let moved = 0;
      list.forEach((o) => { if (o.estado === 'pagado') { setEstado(o, 'etiqueta'); moved++; } });
      if (moved) toast(`${moved} pedido${moved > 1 ? 's' : ''} pasado${moved > 1 ? 's' : ''} a Etiqueta lista`);
      render();
      window.removeEventListener('afterprint', done);
    };
    window.addEventListener('afterprint', done);
    setTimeout(() => window.print(), 50);
  }
  const chunk = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
  $('[data-print-selected]').addEventListener('click', () => printLabels(orders.filter((o) => selected.has(o.id))));

  // ---------- Ajustes ----------
  const dlgSet = $('[data-dlg-settings]'), formSet = $('[data-settings-form]');
  function openSettings() {
    for (const el of formSet.elements) if (el.name) el.value = el.name === 'newPin' ? '' : settings[el.name] ?? '';
    dlgSet.showModal();
  }
  $('[data-open-settings]').addEventListener('click', () => { $('.menu').open = false; openSettings(); });
  formSet.addEventListener('submit', async (e) => {
    e.preventDefault();
    const pin = formSet.elements.newPin.value.trim();
    if (pin && !/^\d{4,8}$/.test(pin)) { toast('El PIN tiene que tener de 4 a 8 números'); return; }
    for (const el of formSet.elements) if (el.name && el.name !== 'newPin') settings[el.name] = el.value.trim();
    store(KEY_SET, settings);
    if (pin) localStorage.setItem(KEY_PIN, await hash(pin));
    dlgSet.close(); toast(pin ? 'Ajustes y PIN guardados' : 'Ajustes guardados');
  });

  // ---------- Respaldo ----------
  function exportJson() {
    $('.menu').open = false;
    const stamp = new Date().toISOString().slice(0, 10);
    download(`gripx-respaldo-${stamp}.json`, JSON.stringify({ v: 1, exported: Date.now(), orders, settings }, null, 2), 'application/json');
    localStorage.setItem(KEY_BACKUP, String(Date.now()));
    render(); toast('Respaldo descargado');
  }
  $$('[data-export-json]').forEach((b) => b.addEventListener('click', exportJson));
  $('[data-import-json]').addEventListener('change', async (e) => {
    const file = e.target.files[0]; if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (!Array.isArray(data.orders)) throw new Error('formato');
      const ids = new Set(orders.map((o) => o.id));
      const nuevos = data.orders.filter((o) => o && o.id && !ids.has(o.id));
      if (!confirm(`El respaldo tiene ${data.orders.length} pedidos; ${nuevos.length} no están cargados acá. ¿Agregarlos?`)) return;
      orders.push(...nuevos);
      if (data.settings && !settings.alias) settings = { ...settings, ...data.settings };
      store(KEY_SET, settings); saveOrders(); render();
      toast(`${nuevos.length} pedidos importados`);
    } catch { toast('El archivo no es un respaldo de GRIPX'); }
    e.target.value = ''; $('.menu').open = false;
  });
  $('[data-export-csv]').addEventListener('click', () => {
    $('.menu').open = false;
    const cols = ['id', 'fecha', 'estado', 'n', 'dni', 'tel', 'dir', 'dep', 'loc', 'prov', 'cp', 'q', 'tot', 'pago', 'carrier', 'tracking', 'nota', 'interna'];
    const rows = orders.map((o) => cols.map((c) => {
      const v = c === 'fecha' ? new Date(o.t).toLocaleString('es-AR') : c === 'estado' ? estadoLabel(o.estado) : o[c] ?? '';
      return '"' + String(v).replace(/"/g, '""') + '"';
    }).join(';'));
    download(`gripx-pedidos-${new Date().toISOString().slice(0, 10)}.csv`, '\ufeff' + [cols.join(';'), ...rows].join('\n'), 'text/csv');
  });

  // cerrar diálogos
  $$('[data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));
  document.addEventListener('click', (e) => { const m = $('.menu'); if (m.open && !m.contains(e.target)) m.open = false; });

  if (!appEl.hidden) render();
})();
