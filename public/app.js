/* Tire Stock Manager — frontend. All data lives in the database behind /api. */
const LOW = 4; // low-stock threshold
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => 'Rs ' + Math.round(n).toLocaleString('en-PK');

let state = { companies: [], sales: [], totals: { revenue: 0, cost: 0, count: 0 } };
let sel = { company: null, size: null };
let salesFilter = 'all';
let ready = false;

const co = id => state.companies.find(c => c.id === id);
const total = c => c.sizes.reduce((a, s) => a + s.qty, 0);

/* ---------- API ---------- */
async function api(path, method = 'GET', body) {
  let r;
  try {
    r = await fetch('/api/' + path, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
      credentials: 'same-origin',
    });
  } catch {
    throw new Error('No connection. Check your internet and try again.');
  }
  const data = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== 'login') { showLogin(); throw new Error('Please log in again.'); }
  if (!r.ok) throw new Error(data.error || 'Something went wrong.');
  return data;
}

// Send a change, then show the fresh state the server returns.
async function mutate(path, method, body) {
  document.body.classList.add('busy');
  try {
    const data = await api(path, method, body);
    setState(data);
    return data;
  } finally {
    document.body.classList.remove('busy');
  }
}

// For one-click actions: report errors as a toast instead of throwing.
async function run(promise, okMsg) {
  try { await promise; if (okMsg) toast(okMsg); }
  catch (e) { toast(e.message, true); }
}

function setState(data) {
  state = { companies: data.companies || [], sales: data.sales || [], totals: data.totals || { revenue: 0, cost: 0, count: 0 } };
  const c = co(sel.company);
  if (!c) sel = { company: state.companies[0]?.id || null, size: null };
  else if (!c.sizes.some(s => s.id === sel.size)) sel.size = null;
  ready = true;
  render();
}

async function load() {
  try { setState(await api('state')); hideLogin(); }
  catch (e) { if (!$('#login').hidden) return; $('#detail').innerHTML = `<div class="loading">${esc(e.message)}</div>`; }
}

/* ---------- Login ---------- */
function showLogin() { $('#login').hidden = false; setTimeout(() => $('#loginForm input').focus(), 0); }
function hideLogin() { $('#login').hidden = true; $('#loginErr').textContent = ''; }

$('#loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  const btn = e.target.querySelector('button'), input = e.target.password;
  btn.disabled = true; $('#loginErr').textContent = '';
  try {
    await api('login', 'POST', { password: input.value });
    input.value = '';
    hideLogin();
    await load();
  } catch (err) {
    $('#loginErr').textContent = err.message;
  } finally {
    btn.disabled = false;
  }
});

/* ---------- Rendering ---------- */
function render() {
  if (!ready) return;
  renderKPIs(); renderCompanies(); renderDetail(); renderSales();
}

function renderKPIs() {
  const all = state.companies.flatMap(c => c.sizes);
  const stock = all.reduce((a, s) => a + s.qty, 0);
  const value = all.reduce((a, s) => a + s.qty * s.cost, 0);
  const rev = state.totals.revenue;
  const cost = state.totals.cost;
  const profit = rev - cost;
  const low = all.filter(s => s.qty <= LOW).length;
  const items = [
    ['Companies', state.companies.length],
    ['Tires in stock', stock.toLocaleString()],
    ['Stock value (cost)', fmt(value)],
    ['Sales revenue', fmt(rev)],
    ['Profit', fmt(profit), profit >= 0 ? 'good' : 'bad'],
    ['Profit margin', rev ? (profit / rev * 100).toFixed(1) + '%' : '—'],
    ['Low / out of stock', low, low ? 'warn' : ''],
  ];
  $('#kpis').innerHTML = items.map(([l, v, c]) => `<div class="kpi"><span>${l}</span><b class="${c || ''}">${v}</b></div>`).join('');
}

function renderCompanies() {
  const q = $('#q').value.trim().toLowerCase();
  const list = state.companies.filter(c => c.name.toLowerCase().includes(q));
  const max = Math.max(1, ...state.companies.map(total));
  $('#coCount').textContent = state.companies.length;
  $('#companyList').innerHTML = list.length ? list.map(c => `
    <button class="co ${c.id === sel.company ? 'on' : ''}" data-co="${c.id}">
      <div class="co-top"><span>${esc(c.name)}</span><span class="mono">${total(c)}</span></div>
      <div class="co-sub">${c.sizes.length} size${c.sizes.length === 1 ? '' : 's'} · ${total(c)} tires</div>
      <div class="bar"><i style="width:${total(c) / max * 100}%"></i></div>
    </button>`).join('')
    : `<p class="empty">${state.companies.length ? 'No match.' : 'No companies yet.'}</p>`;
}

function renderDetail() {
  const c = co(sel.company), el = $('#detail');
  if (!c) { el.innerHTML = `<div class="empty big">Register your first tire company to get started.<br><br><button class="btn primary" data-act="addCo">+ Register company</button></div>`; return; }
  const s = c.sizes.find(x => x.id === sel.size);
  const value = c.sizes.reduce((a, x) => a + x.qty * x.cost, 0);
  el.innerHTML = `
    <div class="detail-head">
      <div><div class="eyebrow">Company</div><h2>${esc(c.name)}</h2></div>
      <div class="head-stats">
        <div><b class="mono">${total(c)}</b><span>tires total</span></div>
        <div><b class="mono">${c.sizes.length}</b><span>sizes</span></div>
        <div><b class="mono">${fmt(value)}</b><span>stock value</span></div>
      </div>
      <div class="head-actions">
        <button class="btn primary" data-act="addSize">+ Add size</button>
        <button class="btn ghost" data-act="renameCo">Rename</button>
        <button class="btn ghost danger" data-act="delCo">Delete</button>
      </div>
    </div>
    <div class="sizes">
      ${c.sizes.map(x => `
        <button class="size ${x.id === sel.size ? 'on' : ''}" data-size="${x.id}">
          <span class="mono sz">${esc(x.size)}</span>
          <span class="q mono">${x.qty}</span>
          <span class="lbl">in stock</span>
          ${x.qty === 0 ? '<em class="tag bad">Out</em>' : x.qty <= LOW ? '<em class="tag warn">Low</em>' : ''}
        </button>`).join('') || '<p class="empty">No sizes yet. Add the first one.</p>'}
    </div>
    ${s ? sizePanel(c, s) : (c.sizes.length ? '<p class="hint">Select a size to see its stock, pricing and actions.</p>' : '')}`;
}

function sizePanel(c, s) {
  const t = total(c), share = t ? Math.round(s.qty / t * 100) : 0;
  const unit = s.price - s.cost, margin = s.price ? unit / s.price * 100 : 0;
  const sold = state.sales.filter(x => x.sid === s.id).reduce((a, x) => a + x.qty, 0);
  return `
  <section class="panel">
    <div>
      <div class="eyebrow">${esc(c.name)} · selected size</div>
      <div class="mono big-size">${esc(s.size)}</div>
      <div class="qty-row">
        <button class="round" data-act="dec" aria-label="Remove one" ${s.qty ? '' : 'disabled'}>−</button>
        <div class="mono big-q">${s.qty}</div>
        <button class="round" data-act="inc" aria-label="Add one">+</button>
      </div>
      <div class="share">${s.qty} of ${t} ${esc(c.name)} tires · ${share}% of this company's stock</div>
      <div class="bar"><i style="width:${share}%"></i></div>
    </div>
    <div>
      <dl class="facts">
        <div><dt>Cost / tire</dt><dd>${fmt(s.cost)}</dd></div>
        <div><dt>Sale price</dt><dd>${fmt(s.price)}</dd></div>
        <div><dt>Profit / tire</dt><dd class="${unit >= 0 ? 'good' : 'bad'}">${fmt(unit)}</dd></div>
        <div><dt>Margin</dt><dd>${margin.toFixed(1)}%</dd></div>
        <div><dt>Units sold</dt><dd>${sold}</dd></div>
        <div><dt>Stock value</dt><dd>${fmt(s.qty * s.cost)}</dd></div>
      </dl>
      <form class="restock" id="restockForm">
        <input id="restockN" type="number" min="1" step="1" placeholder="New stock arrived (qty)">
        <button class="btn" type="submit">Add stock</button>
      </form>
      <div class="panel-actions">
        <button class="btn primary" data-act="sell" ${s.qty ? '' : 'disabled'}>Record sale</button>
        <button class="btn ghost" data-act="editSize">Edit size</button>
        <button class="btn ghost danger" data-act="delSize">Delete size</button>
      </div>
    </div>
  </section>`;
}

function renderSales() {
  document.querySelectorAll('#salesTabs button').forEach(b => b.classList.toggle('on', b.dataset.v === salesFilter));
  const list = state.sales.filter(x => salesFilter === 'all' || x.cid === sel.company);
  if (!list.length) { $('#sales').innerHTML = '<p class="empty">No sales recorded yet.</p>'; return; }
  $('#sales').innerHTML = `<table>
    <thead><tr><th>Date</th><th>Company</th><th>Size</th><th class="num">Qty</th><th class="num">Price / tire</th><th class="num">Revenue</th><th class="num">Profit</th><th></th></tr></thead>
    <tbody>${list.map(x => {
      const rev = x.qty * x.price, p = rev - x.qty * x.cost;
      return `<tr>
        <td>${new Date(x.date).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</td>
        <td>${esc(x.company)}</td><td class="mono">${esc(x.size)}</td>
        <td class="num">${x.qty}</td><td class="num">${fmt(x.price)}</td><td class="num">${fmt(rev)}</td>
        <td class="num ${p >= 0 ? 'good' : 'bad'}">${fmt(p)}</td>
        <td><button class="x" data-act="undoSale" data-id="${x.id}" title="Delete sale and return stock">✕</button></td>
      </tr>`;
    }).join('')}</tbody></table>`;
}

/* ---------- Modals ---------- */
const modal = $('#modal'), mform = $('#mform');
let onOk = null;
function openModal(title, body, okLabel, handler, onOpen) {
  $('#mtitle').textContent = title; $('#mbody').innerHTML = body; $('#mok').textContent = okLabel;
  $('#merr').textContent = ''; $('#mok').disabled = false; onOk = handler; modal.showModal(); onOpen && onOpen();
}
mform.addEventListener('submit', async e => {
  if (e.submitter && e.submitter.value === 'cancel') return;
  e.preventDefault();
  const ok = $('#mok');
  if (ok.disabled) return;
  ok.disabled = true; $('#merr').textContent = '';
  try {
    await onOk(Object.fromEntries(new FormData(mform)));
    modal.close();
  } catch (err) {
    $('#merr').textContent = err.message;
  } finally {
    ok.disabled = false;
  }
});

function companyModal(c) {
  openModal(c ? 'Rename company' : 'Register company',
    `<label>Company name<input name="name" value="${c ? esc(c.name) : ''}" placeholder="e.g. Gallant" maxlength="60" required autofocus></label>`,
    c ? 'Save' : 'Register', async d => {
      const name = d.name.trim();
      if (!name) throw new Error('Enter a name.');
      if (c) return mutate('companies', 'PATCH', { id: c.id, name });
      const res = await mutate('companies', 'POST', { name });
      sel = { company: res.created, size: null }; render();
      toast(`${name} registered. Now add its sizes.`);
    });
}

function sizeModal(c, s) {
  openModal(s ? `Edit ${s.size}` : `Add size to ${c.name}`, `
    <label>Tire size<input name="size" placeholder="e.g. 195/65 R15" value="${s ? esc(s.size) : ''}" maxlength="30" required autofocus></label>
    <div class="row3">
      <label>Qty in stock<input name="qty" type="number" min="0" step="1" value="${s ? s.qty : 0}" required></label>
      <label>Cost price (Rs)<input name="cost" type="number" min="0" step="any" value="${s ? s.cost : ''}" required></label>
      <label>Sale price (Rs)<input name="price" type="number" min="0" step="any" value="${s ? s.price : ''}" required></label>
    </div>`, s ? 'Save' : 'Add size', async d => {
      const body = { size: d.size.trim(), qty: Number(d.qty), cost: Number(d.cost), price: Number(d.price) };
      if (s) return mutate('sizes', 'PATCH', { id: s.id, ...body });
      const res = await mutate('sizes', 'POST', { company_id: c.id, ...body });
      sel.size = res.created; render();
    });
}

function saleModal(cid, sid) {
  if (!state.companies.some(c => c.sizes.some(s => s.qty > 0))) return toast('Nothing in stock to sell yet.');
  cid = cid && co(cid) ? cid : state.companies.find(c => c.sizes.some(s => s.qty > 0)).id;
  openModal('Record sale', `
    <label>Company<select name="c" id="fc">${state.companies.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></label>
    <label>Size<select name="s" id="fs"></select></label>
    <div class="row2">
      <label>Quantity<input name="q" type="number" min="1" step="1" value="1" required></label>
      <label>Sale price / tire (Rs)<input name="p" id="fp" type="number" min="0" step="any" required></label>
    </div>
    <p class="hint" id="fhint"></p>`, 'Record sale', async d => {
      const c = co(d.c), s = c && c.sizes.find(x => x.id === d.s), q = Number(d.q), p = Number(d.p);
      if (!s) throw new Error('Pick a size.');
      if (q > s.qty) throw new Error(`Only ${s.qty} in stock.`);
      await mutate('sales', 'POST', { size_id: s.id, qty: q, price: p });
      sel = { company: c.id, size: s.id }; render();
      toast(`Sold ${q} × ${c.name} ${s.size} · profit ${fmt(q * (p - s.cost))}`);
    }, () => {
      const fc = $('#fc'), fs = $('#fs'), fp = $('#fp'), fh = $('#fhint');
      const fillPrice = () => {
        const s = co(fc.value).sizes.find(x => x.id === fs.value);
        fp.value = s ? s.price : '';
        fh.textContent = s ? `Cost ${fmt(s.cost)} · usual price ${fmt(s.price)} · ${s.qty} in stock` : 'This company has no sizes in stock.';
      };
      const fillSizes = pick => {
        const c = co(fc.value);
        fs.innerHTML = c.sizes.map(x => `<option value="${x.id}" ${x.qty ? '' : 'disabled'}>${esc(x.size)} (${x.qty} in stock)</option>`).join('');
        const first = c.sizes.find(x => x.qty > 0);
        fs.value = pick && c.sizes.some(x => x.id === pick && x.qty) ? pick : (first ? first.id : '');
        fillPrice();
      };
      fc.value = cid; fillSizes(sid);
      fc.onchange = () => fillSizes(); fs.onchange = fillPrice;
    });
}

/* ---------- Events ---------- */
document.addEventListener('click', e => {
  const t = e.target.closest('[data-co],[data-size],[data-act]');
  if (!t || t.closest('dialog')) return;
  if (t.dataset.co) { sel = { company: t.dataset.co, size: null }; return render(); }
  if (t.dataset.size) { sel.size = sel.size === t.dataset.size ? null : t.dataset.size; return render(); }
  const c = co(sel.company), s = c && c.sizes.find(x => x.id === sel.size);
  switch (t.dataset.act) {
    case 'addCo': return companyModal();
    case 'renameCo': return companyModal(c);
    case 'delCo':
      if (confirm(`Delete ${c.name} and all its sizes? Sales history is kept.`)) run(mutate(`companies?id=${c.id}`, 'DELETE'), `${c.name} deleted`);
      return;
    case 'addSize': return sizeModal(c);
    case 'editSize': return sizeModal(c, s);
    case 'delSize':
      if (confirm(`Delete size ${s.size} from ${c.name}?`)) run(mutate(`sizes?id=${s.id}`, 'DELETE'), `${s.size} deleted`);
      return;
    case 'inc': return run(mutate('sizes', 'PATCH', { id: s.id, delta: 1 }));
    case 'dec': return run(mutate('sizes', 'PATCH', { id: s.id, delta: -1 }));
    case 'sell': return saleModal(c?.id, s?.id);
    case 'sellAny': return saleModal(sel.company, sel.size);
    case 'undoSale':
      if (confirm('Delete this sale and return the tires to stock?')) run(mutate(`sales?id=${t.dataset.id}`, 'DELETE'), 'Sale deleted, stock returned');
      return;
    case 'filter': salesFilter = t.dataset.v; return renderSales();
    case 'logout':
      return run(api('logout', 'POST').then(() => {
        ready = false; state = { companies: [], sales: [], totals: { revenue: 0, cost: 0, count: 0 } };
        $('#kpis').innerHTML = ''; $('#companyList').innerHTML = ''; $('#sales').innerHTML = '';
        $('#detail').innerHTML = '';
        showLogin();
      }));
    case 'theme': {
      const r = document.documentElement;
      const dark = r.dataset.theme ? r.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
      r.dataset.theme = dark ? 'light' : 'dark';
      try { localStorage.setItem('theme', r.dataset.theme); } catch {}
      return;
    }
  }
});

// "Add stock" form (delivery arrived)
document.addEventListener('submit', e => {
  if (e.target.id !== 'restockForm') return;
  e.preventDefault();
  const n = parseInt($('#restockN').value, 10), c = co(sel.company), s = c && c.sizes.find(x => x.id === sel.size);
  if (!(n > 0) || !s) return toast('Enter how many tires arrived.', true);
  run(mutate('sizes', 'PATCH', { id: s.id, delta: n }), `Added ${n} × ${s.size}`);
});

$('#q').addEventListener('input', renderCompanies);

let toastTimer;
function toast(msg, isErr = false) {
  const el = $('#toast'); el.textContent = msg; el.classList.toggle('err', isErr); el.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
}

try { const t = localStorage.getItem('theme'); if (t) document.documentElement.dataset.theme = t; } catch {}
load();
