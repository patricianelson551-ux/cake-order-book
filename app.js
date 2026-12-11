(function () {
  'use strict';
  var PRO = !!window.COB_PRO;
  var FREE_LIMIT = 5;
  var KEY = 'cob.v1';

  var DEFAULTS = {
    settings: { currency: '$', hourlyRate: 12, overheadPct: 0, marginPct: 40, depositPct: 50, businessName: '', bakerName: '' },
    ingredients: [],
    orders: []
  };

  var state = load();

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) {
        var s = JSON.parse(raw);
        if (s && s.settings) {
          s.ingredients = s.ingredients || [];
          s.orders = s.orders || [];
          return s;
        }
      }
    } catch (e) {}
    return JSON.parse(JSON.stringify(DEFAULTS));
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { alert('Could not save on this device. Storage may be full or blocked.'); }
  }
  function uid() { return Math.random().toString(36).slice(2, 9); }
  function num(v) { var n = parseFloat(v); return isFinite(n) ? n : 0; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function money(n) {
    var c = state.settings.currency || '$';
    var v = Math.round((Number(n) || 0) * 100) / 100;
    return c + v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function round2(n) { return Math.round(n * 100) / 100; }
  function fmtDate(d) {
    if (!d) return '';
    var p = String(d).split('-');
    if (p.length !== 3) return d;
    var dt = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    return dt.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  }
  function daysUntil(d) {
    if (!d) return null;
    var p = String(d).split('-');
    var dt = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    var today = new Date(); today.setHours(0, 0, 0, 0);
    return Math.round((dt - today) / 86400000);
  }
  function ingredient(id) {
    for (var i = 0; i < state.ingredients.length; i++) if (state.ingredients[i].id === id) return state.ingredients[i];
    return null;
  }
  function costPerUnit(ing) {
    var size = num(ing.packSize);
    if (!size) return 0;
    return num(ing.packPrice) / size;
  }

  function calc(o) {
    var s = state.settings;
    var ingCost = 0;
    var missing = 0;
    (o.lines || []).forEach(function (l) {
      var i = ingredient(l.ingredientId);
      if (!i) return;
      if (!num(i.packSize) || !num(i.packPrice)) { missing++; return; }
      ingCost += num(l.qty) * costPerUnit(i);
    });
    var labour = num(o.hours) * num(s.hourlyRate);
    var subtotal = ingCost + num(o.packaging) + num(o.delivery) + labour;
    var overhead = subtotal * num(s.overheadPct) / 100;
    var cost = subtotal + overhead;
    var margin = num(s.marginPct);
    var price;
    if (num(o.priceOverride) > 0) price = num(o.priceOverride);
    else price = margin >= 100 ? cost * 2 : cost / (1 - margin / 100);
    price = Math.round(price * 2) / 2;
    var deposit = Math.round(price * num(s.depositPct) / 100 * 100) / 100;
    var paid = num(o.paid);
    return {
      ingCost: round2(ingCost), labour: round2(labour), overhead: round2(overhead),
      cost: round2(cost), price: round2(price), deposit: deposit, paid: round2(paid),
      balance: round2(price - paid), profit: round2(price - cost), missing: missing,
      perServing: num(o.servings) > 0 ? round2(price / num(o.servings)) : null
    };
  }

  function monthTotals() {
    var now = new Date();
    var rev = 0, profit = 0, due = 0, count = 0;
    state.orders.forEach(function (o) {
      var c = calc(o);
      if (o.status === 'delivered' || o.status === 'paid') {
        var d = o.dueDate ? new Date(o.dueDate) : new Date(o.createdAt || Date.now());
        if (d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()) {
          rev += c.price; profit += c.profit; count++;
        }
      }
      if (o.status !== 'paid') due += Math.max(0, c.balance);
    });
    return { rev: round2(rev), profit: round2(profit), due: round2(due), count: count };
  }

  function statusChip(s) {
    return '<span class="chip ' + esc(s) + '">' + esc(s) + '</span>';
  }

  function upsellBlock() {
    return '' +
      '<div class="card upsell">' +
      '<h3>Free version: ' + FREE_LIMIT + ' orders</h3>' +
      '<p class="small muted" style="margin:0 0 12px">The free version keeps ' + FREE_LIMIT + ' orders at a time. The full version keeps unlimited orders, adds the printable quote sheet and a year of order history, and costs less than one cake.</p>' +
      '<a class="btn primary" href="https://chipeur4.gumroad.com/l/cake-order-book" target="_blank" rel="noopener">Get the full version</a>' +
      '</div>';
  }

  /* ---------- views ---------- */

  function viewOrders() {
    var t = monthTotals();
    var orders = state.orders.slice().sort(function (a, b) {
      if (a.status === 'paid' && b.status !== 'paid') return 1;
      if (b.status === 'paid' && a.status !== 'paid') return -1;
      return String(a.dueDate || '9999').localeCompare(String(b.dueDate || '9999'));
    });
    var html = '<div class="stats">' +
      '<div class="stat"><div class="k">This month</div><div class="v">' + money(t.rev) + '</div><div class="n">' + t.count + ' delivered order' + (t.count === 1 ? '' : 's') + '</div></div>' +
      '<div class="stat"><div class="k">Profit this month</div><div class="v">' + money(t.profit) + '</div><div class="n">after cost and your time</div></div>' +
      '<div class="stat"><div class="k">Still owed to you</div><div class="v">' + money(t.due) + '</div><div class="n">deposits and balances</div></div>' +
      '</div>';

    if (!state.orders.length) {
      html += '<div class="card"><div class="empty">' +
        '<h3>No orders yet</h3>' +
        '<p>Price your next cake, send the quote, and keep the deposit and balance in one place.</p>' +
        '<div class="row" style="justify-content:center;margin-top:14px">' +
        '<a class="btn primary" href="#/order/new">Add your first order</a>' +
        '<a class="btn" href="#/ingredients">Set up ingredients</a>' +
        '</div></div></div>';
      return html;
    }

    html += '<div class="card"><div class="row"><h2 style="font-size:18px">Orders</h2><div class="spacer"></div>' +
      (canAdd() ? '<a class="btn primary small" href="#/order/new">New order</a>' : '') + '</div><div style="height:12px"></div><ul class="list">';
    orders.forEach(function (o) {
      var c = calc(o);
      var d = daysUntil(o.dueDate);
      var when = o.dueDate ? fmtDate(o.dueDate) : 'no date';
      if (d !== null && d >= 0 && d <= 3 && o.status !== 'paid' && o.status !== 'delivered') when = d === 0 ? 'today' : (d === 1 ? 'tomorrow' : 'in ' + d + ' days');
      html += '<li><a class="order" href="#/order/' + o.id + '">' +
        '<div class="l1"><span class="who">' + esc(o.customer || 'No name') + '</span>' + statusChip(o.status || 'quoted') + '<span class="when">' + esc(when) + '</span></div>' +
        '<div class="cake">' + esc(o.cake || 'Cake') + '</div>' +
        '<div class="money"><span>' + money(c.price) + '</span><span class="muted">deposit ' + money(c.deposit) + '</span>' + (c.balance > 0 ? '<span class="muted">owed ' + money(c.balance) + '</span>' : '<span class="badge">paid</span>') + '</div>' +
        '</a></li>';
    });
    html += '</ul></div>';
    if (!PRO) html += upsellBlock();
    return html;
  }

  function canAdd() { return PRO || state.orders.length < FREE_LIMIT; }

  function viewOrderForm(id) {
    var o = id ? findOrder(id) : null;
    var isNew = !o;
    if (isNew) {
      o = { id: uid(), customer: '', cake: '', dueDate: '', status: 'quoted', hours: 4, packaging: 0, delivery: 0, servings: 0, paid: 0, priceOverride: '', notes: '', lines: [], createdAt: new Date().toISOString() };
    }
    if (isNew && !canAdd()) {
      return '<div class="card"><h2>You have used the ' + FREE_LIMIT + ' free orders</h2><p class="sub">The full version keeps unlimited orders and adds the printable quote sheet.</p></div>' + upsellBlock();
    }
    var opts = state.ingredients.map(function (i) {
      return '<option value="' + i.id + '">' + esc(i.name) + (num(i.packPrice) && num(i.packSize) ? ' (' + money(costPerUnit(i)) + ' per ' + esc(i.unit || 'unit') + ')' : ' (set a price)') + '</option>';
    }).join('');
    var lines = (o.lines || []).map(function (l, idx) {
      var i = ingredient(l.ingredientId);
      return '<div class="line" data-idx="' + idx + '">' +
        '<div><label>Ingredient</label><select class="l-ing">' + opts.replace('value="' + l.ingredientId + '"', 'value="' + l.ingredientId + '" selected') + '</select></div>' +
        '<div><label>Amount' + (i && i.unit ? ' (' + esc(i.unit) + ')' : '') + '</label><input class="l-qty" type="number" step="any" min="0" value="' + esc(l.qty) + '"></div>' +
        '<div><button type="button" class="btn small ghost l-del" title="Remove">✕</button></div>' +
        '</div>';
    }).join('');

    var c = calc(o);
    return '<form id="order-form" class="card" data-id="' + o.id + '">' +
      '<h2>' + (isNew ? 'New order' : 'Edit order') + '</h2>' +
      '<p class="sub">Fill what you know. The price updates as you type.</p>' +
      '<div style="height:14px"></div>' +
      '<div class="grid g2">' +
      '<div><label>Customer</label><input name="customer" value="' + esc(o.customer) + '" placeholder="Name or Instagram handle" required></div>' +
      '<div><label>Due date</label><input name="dueDate" type="date" value="' + esc(o.dueDate) + '"></div>' +
      '</div><div style="height:12px"></div>' +
      '<div><label>What is the cake</label><input name="cake" value="' + esc(o.cake) + '" placeholder="Biscoff drip cake, 8 inch, 3 layers"></div>' +
      '<div style="height:12px"></div>' +
      '<div class="grid g3">' +
      '<div><label>Status</label><select name="status">' +
      ['quoted', 'confirmed', 'delivered', 'paid'].map(function (s) { return '<option value="' + s + '"' + (o.status === s ? ' selected' : '') + '>' + s + '</option>'; }).join('') +
      '</select></div>' +
      '<div><label>Servings (optional)</label><input name="servings" type="number" step="1" min="0" value="' + esc(o.servings || '') + '"></div>' +
      '<div><label>Already paid</label><input name="paid" type="number" step="any" min="0" value="' + esc(o.paid || '') + '" placeholder="0"></div>' +
      '</div>' +
      '<hr>' +
      '<div class="row"><h3 style="font-size:16px">Ingredients</h3><div class="spacer"></div><a class="btn small" href="#/ingredients">Manage list</a></div>' +
      '<p class="sub" style="margin-bottom:10px">' + (state.ingredients.length ? 'Add what this cake uses, with the amount in the same unit you priced the pack in.' : 'Add your ingredients and pack prices once, then reuse them here.') + '</p>' +
      '<div class="lines" id="lines">' + lines + '</div>' +
      '<div style="margin-top:10px"><button type="button" class="btn small" id="add-line">+ Add ingredient</button></div>' +
      '<hr>' +
      '<div class="grid g3">' +
      '<div><label>Hours of work</label><input name="hours" type="number" step="any" min="0" value="' + esc(o.hours) + '"></div>' +
      '<div><label>Packaging</label><input name="packaging" type="number" step="any" min="0" value="' + esc(o.packaging) + '"></div>' +
      '<div><label>Delivery or fuel</label><input name="delivery" type="number" step="any" min="0" value="' + esc(o.delivery) + '"></div>' +
      '</div>' +
      '<div style="height:12px"></div>' +
      '<div><label>Your price (leave empty to use the suggested price)</label><input name="priceOverride" type="number" step="any" min="0" value="' + esc(o.priceOverride) + '" placeholder="Suggested: ' + money(c.price) + '"></div>' +
      '<div style="height:12px"></div>' +
      '<div><label>Notes</label><textarea name="notes" rows="2" placeholder="Allergies, colour, pickup time">' + esc(o.notes) + '</textarea></div>' +
      '<hr>' +
      '<div id="live-totals">' + totalsHtml(c) + '</div>' +
      '<div style="height:14px"></div>' +
      '<div class="row"><button class="btn primary" type="submit">Save order</button><a class="btn ghost" href="#/orders">Cancel</a></div>' +
      '</form>';
  }

  function totalsHtml(c) {
    var warn = c.missing ? '<div class="notice" style="margin-bottom:10px">' + c.missing + ' ingredient line' + (c.missing === 1 ? '' : 's') + ' have no pack price yet, so they count as zero. Set them in Ingredients.</div>' : '';
    return warn +
      '<div class="total"><span class="lbl">Ingredients</span><span>' + money(c.ingCost) + '</span></div>' +
      '<div class="total"><span class="lbl">Your time</span><span>' + money(c.labour) + '</span></div>' +
      '<div class="total"><span class="lbl">Overhead</span><span>' + money(c.overhead) + '</span></div>' +
      '<div class="total"><span class="lbl">Cost</span><span>' + money(c.cost) + '</span></div>' +
      '<div class="total big"><span>Price to quote</span><span>' + money(c.price) + '</span></div>' +
      '<div class="total"><span class="lbl">Deposit to ask</span><span>' + money(c.deposit) + '</span></div>' +
      '<div class="total"><span class="lbl">Profit after cost</span><span>' + money(c.profit) + '</span></div>' +
      (c.perServing ? '<div class="total"><span class="lbl">Per serving</span><span>' + money(c.perServing) + '</span></div>' : '');
  }

  function findOrder(id) {
    for (var i = 0; i < state.orders.length; i++) if (state.orders[i].id === id) return state.orders[i];
    return null;
  }

  function quoteText(o, c) {
    var s = state.settings;
    var lines = [];
    lines.push('Hi ' + (o.customer || 'there') + ',');
    lines.push('');
    lines.push('Here is the quote for ' + (o.cake || 'your cake') + (o.dueDate ? ' for ' + fmtDate(o.dueDate) : '') + '.');
    lines.push('');
    lines.push('Price: ' + money(c.price));
    lines.push('Deposit to confirm: ' + money(c.deposit));
    lines.push('Balance on collection: ' + money(Math.max(0, c.balance)));
    if (o.notes) { lines.push(''); lines.push('Notes: ' + o.notes); }
    lines.push('');
    lines.push('Thank you,');
    lines.push(s.businessName || s.bakerName || '');
    return lines.join('\n').replace(/\n+$/, '');
  }

  function viewOrder(id) {
    var o = findOrder(id);
    if (!o) return '<div class="card">Order not found. <a href="#/orders">Back to orders</a></div>';
    var c = calc(o);
    var q = quoteText(o, c);
    return '<div class="card">' +
      '<div class="row"><h2>' + esc(o.customer || 'No name') + '</h2>' + statusChip(o.status || 'quoted') + '<div class="spacer"></div><a class="btn small" href="#/order/' + o.id + '/edit">Edit</a></div>' +
      '<p class="sub">' + esc(o.cake || 'Cake') + (o.dueDate ? ' · due ' + fmtDate(o.dueDate) : '') + '</p>' +
      '<div style="height:14px"></div>' +
      totalsHtml(c) +
      '<div class="total"><span class="lbl">Paid so far</span><span>' + money(c.paid) + '</span></div>' +
      '<div class="total"><span class="lbl">Balance owed</span><span>' + money(Math.max(0, c.balance)) + '</span></div>' +
      '</div>' +
      '<div class="card"><h3 style="font-size:16px">Quote to send</h3>' +
      '<p class="sub">Copy this into WhatsApp, Instagram or email.</p><div style="height:10px"></div>' +
      '<div class="quote" id="quote-text">' + esc(q) + '</div>' +
      '<div class="row no-print" style="margin-top:12px"><button class="btn small" id="copy-quote">Copy quote</button>' +
      '<a class="btn small" href="#/print/' + o.id + '">Print or save PDF</a></div></div>' +
      '<div class="card no-print"><div class="row">' +
      '<button class="btn small" data-act="paid">Mark deposit received</button>' +
      '<button class="btn small" data-act="delivered">Mark delivered</button>' +
      '<button class="btn small" data-act="fullypaid">Mark fully paid</button>' +
      '<div class="spacer"></div><button class="btn small danger" data-act="delete">Delete</button>' +
      '</div><p class="sub" style="margin-top:10px">Data lives in this browser only. Use Settings to download a backup.</p></div>';
  }

  function viewPrint(id) {
    var o = findOrder(id);
    if (!o) return '<div class="card">Order not found.</div>';
    var c = calc(o);
    var s = state.settings;
    return '<div class="card" style="max-width:560px">' +
      '<h2 style="font-size:22px">' + esc(s.businessName || 'Cake quote') + '</h2>' +
      '<p class="sub">' + (o.dueDate ? 'For ' + fmtDate(o.dueDate) : '') + '</p>' +
      '<hr>' +
      '<div class="total"><span class="lbl">Customer</span><span>' + esc(o.customer) + '</span></div>' +
      '<div class="total"><span class="lbl">Cake</span><span>' + esc(o.cake) + '</span></div>' +
      '<div class="total big"><span>Price</span><span>' + money(c.price) + '</span></div>' +
      '<div class="total"><span class="lbl">Deposit to confirm</span><span>' + money(c.deposit) + '</span></div>' +
      '<div class="total"><span class="lbl">Balance on collection</span><span>' + money(Math.max(0, c.balance)) + '</span></div>' +
      (o.notes ? '<hr><p class="small">' + esc(o.notes) + '</p>' : '') +
      '</div>' +
      '<div class="row no-print"><button class="btn primary" id="do-print">Print</button><a class="btn ghost" href="#/order/' + o.id + '">Back</a></div>';
  }

  function viewIngredients() {
    var rows = state.ingredients.map(function (i) {
      return '<div class="line" data-id="' + i.id + '" style="grid-template-columns:1fr 90px 90px 90px 34px">' +
        '<div><label>Name</label><input class="i-name" value="' + esc(i.name) + '"></div>' +
        '<div><label>Pack price</label><input class="i-price" type="number" step="any" min="0" value="' + esc(i.packPrice) + '"></div>' +
        '<div><label>Pack size</label><input class="i-size" type="number" step="any" min="0" value="' + esc(i.packSize) + '"></div>' +
        '<div><label>Unit</label><input class="i-unit" value="' + esc(i.unit) + '" placeholder="g"></div>' +
        '<div><button class="btn small ghost i-del" type="button">✕</button></div>' +
        '</div>';
    }).join('');
    return '<div class="card"><h2>Ingredients</h2>' +
      '<p class="sub">Pack price and pack size are what you paid and how much is in it. A 1 kg bag of flour for ' + esc(state.settings.currency) + '2 is price 2, size 1000, unit g.</p>' +
      '<div style="height:14px"></div>' +
      '<div class="lines" id="ing-list">' + rows + '</div>' +
      '<div class="row" style="margin-top:12px"><button class="btn primary small" id="ing-add">+ Add ingredient</button></div>' +
      '</div>';
  }

  function viewSettings() {
    var s = state.settings;
    return '<form class="card" id="settings-form">' +
      '<h2>Settings</h2><p class="sub">These apply to every order.</p><div style="height:14px"></div>' +
      '<div class="grid g3">' +
      '<div><label>Currency symbol</label><input name="currency" value="' + esc(s.currency) + '" maxlength="3"></div>' +
      '<div><label>Your hourly rate</label><input name="hourlyRate" type="number" step="any" min="0" value="' + esc(s.hourlyRate) + '"></div>' +
      '<div><label>Overhead %</label><input name="overheadPct" type="number" step="any" min="0" value="' + esc(s.overheadPct) + '"></div>' +
      '</div><div style="height:12px"></div>' +
      '<div class="grid g3">' +
      '<div><label>Margin %</label><input name="marginPct" type="number" step="any" min="0" max="95" value="' + esc(s.marginPct) + '"></div>' +
      '<div><label>Deposit %</label><input name="depositPct" type="number" step="any" min="0" max="100" value="' + esc(s.depositPct) + '"></div>' +
      '<div><label>Your business name</label><input name="businessName" value="' + esc(s.businessName) + '" placeholder="Sweet by Sam"></div>' +
      '</div><div style="height:14px"></div>' +
      '<div class="row"><button class="btn primary" type="submit">Save settings</button></div>' +
      '</form>' +
      '<div class="card"><h3 style="font-size:16px">Your data</h3>' +
      '<p class="sub">Everything is stored in this browser on this device. Nobody else can see it, and nothing is uploaded.</p>' +
      '<div class="row" style="margin-top:12px"><button class="btn small" id="export">Download backup</button>' +
      '<label class="btn small" style="margin:0">Restore backup<input type="file" id="import" accept="application/json" hidden></label>' +
      '<button class="btn small danger" id="wipe">Erase everything</button></div></div>' +
      (PRO ? '<div class="card"><span class="badge">Full version</span><p class="sub" style="margin-top:8px">Unlimited orders are on for this copy.</p></div>' : upsellBlock());
  }

  function viewHelp() {
    return '<div class="card"><h2>How the price is worked out</h2>' +
      '<p class="sub">Cost = ingredients + packaging + delivery + your hours at your rate, plus overhead.</p>' +
      '<p class="sub">Price = cost ÷ (1 − margin). A 40% margin means 40% of the price is yours, which is not the same as adding 40% on top.</p>' +
      '<hr><h3 style="font-size:16px">First five minutes</h3>' +
      '<ol class="small muted" style="padding-left:18px;line-height:1.7"><li>Settings: set your hourly rate, margin and deposit.</li><li>Ingredients: add what you buy, with pack price and pack size.</li><li>New order: pick the ingredients, add hours, get the price and the quote text.</li></ol>' +
      '<hr><h3 style="font-size:16px">Free and full version</h3>' +
      '<p class="sub">Free keeps ' + FREE_LIMIT + ' orders. The full version keeps unlimited orders and the printable quote sheet.</p>' +
      '<hr><h3 style="font-size:16px">Your data</h3>' +
      '<p class="sub">Stored in this browser only. Download a backup from Settings before you clear your browser.</p></div>';
  }

  /* ---------- render ---------- */

  var app = document.getElementById('app');

  function route() {
    var h = (location.hash || '#/orders').replace(/^#/, '');
    var parts = h.split('/').filter(Boolean);
    var v = parts[0] || 'orders';
    var html = '', after = null;

    if (v === 'orders') html = viewOrders();
    else if (v === 'order' && parts[1] === 'new') { html = viewOrderForm(null); after = bindForm; }
    else if (v === 'order' && parts[2] === 'edit') { html = viewOrderForm(parts[1]); after = bindForm; }
    else if (v === 'order') { html = viewOrder(parts[1]); after = bindOrder; }
    else if (v === 'print') { html = viewPrint(parts[1]); after = bindPrint; }
    else if (v === 'ingredients') { html = viewIngredients(); after = bindIngredients; }
    else if (v === 'settings') { html = viewSettings(); after = bindSettings; }
    else if (v === 'help') html = viewHelp();
    else html = viewOrders();

    app.innerHTML = html;
    document.querySelectorAll('.tab').forEach(function (t) {
      t.classList.toggle('on', t.getAttribute('href') === '#/' + (v === 'order' || v === 'print' ? 'orders' : v));
    });
    if (after) after();
    window.scrollTo(0, 0);
  }

  function formData(form) {
    var o = {};
    Array.prototype.forEach.call(form.elements, function (el) {
      if (el.name) o[el.name] = el.value;
    });
    return o;
  }

  function bindForm() {
    var form = document.getElementById('order-form');
    if (!form) return;
    var id = form.getAttribute('data-id');
    var existing = findOrder(id);
    var draft = existing ? JSON.parse(JSON.stringify(existing)) : { id: id, lines: [], createdAt: new Date().toISOString() };

    function collect() {
      var d = formData(form);
      draft.customer = d.customer; draft.cake = d.cake; draft.dueDate = d.dueDate; draft.status = d.status;
      draft.hours = num(d.hours); draft.packaging = num(d.packaging); draft.delivery = num(d.delivery);
      draft.servings = num(d.servings); draft.paid = num(d.paid); draft.notes = d.notes;
      draft.priceOverride = d.priceOverride === '' ? '' : num(d.priceOverride);
      draft.lines = Array.prototype.map.call(document.querySelectorAll('#lines .line'), function (row) {
        return { ingredientId: row.querySelector('.l-ing').value, qty: num(row.querySelector('.l-qty').value) };
      });
      return draft;
    }
    function refresh() {
      var c = calc(collect());
      var box = document.getElementById('live-totals');
      if (box) box.innerHTML = totalsHtml(c);
    }
    form.addEventListener('input', refresh);
    form.addEventListener('change', refresh);

    document.getElementById('add-line').addEventListener('click', function () {
      if (!state.ingredients.length) { location.hash = '#/ingredients'; return; }
      collect();
      draft.lines.push({ ingredientId: state.ingredients[0].id, qty: 0 });
      app.innerHTML = viewOrderForm(draft.id); // re-render
      // preserve typed values
      var f2 = document.getElementById('order-form');
      ['customer', 'cake', 'dueDate', 'status', 'servings', 'paid', 'hours', 'packaging', 'delivery', 'priceOverride', 'notes'].forEach(function (k) {
        if (f2.elements[k]) f2.elements[k].value = draft[k] == null ? '' : draft[k];
      });
      bindForm();
    });

    document.querySelectorAll('.l-del').forEach(function (b) {
      b.addEventListener('click', function () {
        collect();
        var row = b.closest('.line');
        var idx = Number(row.getAttribute('data-idx'));
        draft.lines.splice(idx, 1);
        app.innerHTML = viewOrderForm(draft.id);
        var f2 = document.getElementById('order-form');
        ['customer', 'cake', 'dueDate', 'status', 'servings', 'paid', 'hours', 'packaging', 'delivery', 'priceOverride', 'notes'].forEach(function (k) {
          if (f2.elements[k]) f2.elements[k].value = draft[k] == null ? '' : draft[k];
        });
        bindForm();
      });
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var o = collect();
      if (!o.customer) { alert('Add a customer name.'); return; }
      var idx = -1;
      for (var i = 0; i < state.orders.length; i++) if (state.orders[i].id === o.id) idx = i;
      if (idx >= 0) state.orders[idx] = o; else state.orders.push(o);
      save();
      location.hash = '#/order/' + o.id;
    });
  }

  function bindOrder() {
    var id = (location.hash.split('/')[2] || '');
    var copyBtn = document.getElementById('copy-quote');
    if (copyBtn) copyBtn.addEventListener('click', function () {
      var t = document.getElementById('quote-text').textContent;
      if (navigator.clipboard) navigator.clipboard.writeText(t).then(function () { copyBtn.textContent = 'Copied'; setTimeout(function () { copyBtn.textContent = 'Copy quote'; }, 1500); });
      else { var ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); copyBtn.textContent = 'Copied'; }
    });
    document.querySelectorAll('[data-act]').forEach(function (b) {
      b.addEventListener('click', function () {
        var o = findOrder(id);
        if (!o) return;
        var c = calc(o);
        var act = b.getAttribute('data-act');
        if (act === 'delete') {
          if (!confirm('Delete this order?')) return;
          state.orders = state.orders.filter(function (x) { return x.id !== id; });
          save(); location.hash = '#/orders'; return;
        }
        if (act === 'paid') { o.paid = c.deposit; o.status = 'confirmed'; }
        if (act === 'delivered') { o.status = 'delivered'; }
        if (act === 'fullypaid') { o.paid = c.price; o.status = 'paid'; }
        save(); route();
      });
    });
  }

  function bindPrint() {
    var b = document.getElementById('do-print');
    if (b) b.addEventListener('click', function () { window.print(); });
  }

  function bindIngredients() {
    var list = document.getElementById('ing-list');
    document.getElementById('ing-add').addEventListener('click', function () {
      state.ingredients.push({ id: uid(), name: '', packPrice: 0, packSize: 0, unit: '' });
      save(); route();
      var inputs = document.querySelectorAll('#ing-list .i-name');
      if (inputs.length) inputs[inputs.length - 1].focus();
    });
    function sync() {
      Array.prototype.forEach.call(document.querySelectorAll('#ing-list .line'), function (row) {
        var id = row.getAttribute('data-id');
        var ing = ingredient(id);
        if (!ing) return;
        ing.name = row.querySelector('.i-name').value;
        ing.packPrice = num(row.querySelector('.i-price').value);
        ing.packSize = num(row.querySelector('.i-size').value);
        ing.unit = row.querySelector('.i-unit').value;
      });
      save();
    }
    list.addEventListener('input', sync);
    list.addEventListener('change', sync);
    document.querySelectorAll('.i-del').forEach(function (b) {
      b.addEventListener('click', function () {
        var id = b.closest('.line').getAttribute('data-id');
        state.ingredients = state.ingredients.filter(function (x) { return x.id !== id; });
        save(); route();
      });
    });
  }

  function bindSettings() {
    var form = document.getElementById('settings-form');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var d = formData(form);
      state.settings.currency = d.currency || '$';
      state.settings.hourlyRate = num(d.hourlyRate);
      state.settings.overheadPct = num(d.overheadPct);
      state.settings.marginPct = num(d.marginPct);
      state.settings.depositPct = num(d.depositPct);
      state.settings.businessName = d.businessName;
      save(); route();
    });
    document.getElementById('export').addEventListener('click', function () {
      var blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'cake-order-book-backup.json';
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    });
    document.getElementById('import').addEventListener('change', function (e) {
      var f = e.target.files[0];
      if (!f) return;
      var r = new FileReader();
      r.onload = function () {
        try {
          var s = JSON.parse(r.result);
          if (!s.settings) throw new Error('bad');
          state = s; state.ingredients = state.ingredients || []; state.orders = state.orders || [];
          save(); route(); alert('Backup restored.');
        } catch (err) { alert('That file is not a backup from this app.'); }
      };
      r.readAsText(f);
    });
    document.getElementById('wipe').addEventListener('click', function () {
      if (!confirm('Erase all orders and ingredients on this device?')) return;
      state = JSON.parse(JSON.stringify(DEFAULTS)); save(); route();
    });
  }

  window.addEventListener('hashchange', route);
  route();
})();
