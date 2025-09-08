const state = { token: null, user: null, cart: [] };

const $ = s => document.querySelector(s);
const $$ = s => document.querySelectorAll(s);
const api = (path, opts = {}) =>
  fetch(path, {
    ...opts,
    headers: {
      'Content-Type': 'application/json',
      ...(state.token ? { Authorization: `Bearer ${state.token}` } : {}),
      ...(opts.headers || {})
    }
  }).then(r => r.json());

// Highlight one of the auth cards and focus the first field
function showAuth(mode) {
    const loginCard = document.querySelector('#loginForm')?.closest('.auth-card');
    const regCard = document.querySelector('#registerForm')?.closest('.auth-card');
    loginCard?.classList.remove('active');
    regCard?.classList.remove('active');
    $('#authModal').style.display = 'flex';
    if (mode === 'register') {
      regCard?.classList.add('active');
      $('#registerForm').scrollIntoView({ behavior: 'smooth', block: 'center' });
      $('#registerForm').querySelector('input[name="name"]')?.focus();
    } else {
      loginCard?.classList.add('active');
      $('#loginForm').scrollIntoView({ behavior: 'smooth', block: 'center' });
      $('#loginForm').querySelector('input[name="email"]')?.focus();
    }
  }

function setSession(user, token) {
  state.user = user || null;
  state.token = token || null;
  $('#whoami').textContent = user ? `${user.role}: ${user.name}` : 'Guest';
  $('#logoutBtn').style.display = user ? 'inline-block' : 'none';
  refreshCartCount();
  toggleRoleTabs();
}

function toggleRoleTabs() {
  $('#tab-weaver').style.display = (state.user?.role === 'Weaver') ? 'block' : 'none';
  $('#tab-ngo').style.display = (state.user?.role === 'NGO') ? 'block' : 'none';
}

function showTab(name) {
  $$('.menu li').forEach(li => li.classList.toggle('is-active', li.dataset.tab === name));
  $$('.tab').forEach(t => t.classList.remove('visible'));
  $(`#tab-${name}`).classList.add('visible');
}

async function login(email, password) {
  const res = await api('/api/login', { method: 'POST', body: JSON.stringify({ email, password }) });
  if (res.error) return alert(res.error);
  setSession(res.user, res.token);
  await loadCart();
  refreshAll();
}

async function logout() {
  if (state.token) await api('/api/logout', { method: 'POST', body: JSON.stringify({ token: state.token }) });
  setSession(null, null);
  state.cart = [];
  refreshAll();
}

function bindGlobals() {
  $$('.menu li').forEach(li => li.addEventListener('click', () => showTab(li.dataset.tab)));

  // Open auth on Signup view by default
  $('#openAuth').addEventListener('click', () => showAuth('register'));
  $('#closeAuth').addEventListener('click', () => $('#authModal').style.display = 'none');
  $('#logoutBtn').addEventListener('click', logout);

  // Jump links between cards
  $('#gotoSignup')?.addEventListener('click', e => { e.preventDefault(); showAuth('register'); });
  $('#gotoLogin')?.addEventListener('click', e => { e.preventDefault(); showAuth('login'); });

  $('#openCart').addEventListener('click', async () => {
    if (!state.user) { showAuth('register'); return; }
    await loadCart();
    $('#cartDrawer').style.display = 'flex';
  });
  $('#closeCart').addEventListener('click', () => $('#cartDrawer').style.display = 'none');
}

function bindForms() {
  $('#loginForm').addEventListener('submit', async e => {
    e.preventDefault();
    const { email, password } = Object.fromEntries(new FormData(e.target).entries());
    await login(email, password);
    $('#authModal').style.display = 'none';
  });

  $('#registerForm').addEventListener('submit', async e => {
    e.preventDefault();
    const payload = Object.fromEntries(new FormData(e.target).entries());
    const res = await api('/api/register', { method: 'POST', body: JSON.stringify(payload) });
    if (res.error) return alert(res.error);
    
    // Close modal first
    $('#authModal').style.display = 'none';
    
    // Show success message
    alert('Registration successful! Please log in with your new account.');
    
    // Clear the registration form
    e.target.reset();
    
    // Reopen modal in login mode with prefilled email
    setTimeout(() => {
      const loginEmail = $('#loginForm').querySelector('input[name="email"]');
      if (loginEmail) loginEmail.value = payload.email;
      showAuth('login');
      $('#loginForm').querySelector('input[name="password"]')?.focus();
    }, 100);
  });

  $('#uploadForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target).entries());
    data.price = Number(data.price);
    const r = await api('/api/products', { method: 'POST', body: JSON.stringify(data) });
    if (r.error) return alert(r.error);
    e.target.reset(); refreshAll();
  });

  $('#storyForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target).entries());
    const r = await api('/api/stories', { method: 'POST', body: JSON.stringify(data) });
    if (r.error) return alert(r.error);
    e.target.reset(); refreshAll();
  });

  $('#campaignForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target).entries());
    data.targetAmount = Number(data.targetAmount);
    const r = await api('/api/campaigns', { method: 'POST', body: JSON.stringify(data) });
    if (r.error) return alert(r.error);
    e.target.reset(); refreshAll();
  });

  $('#checkoutBtn').addEventListener('click', async () => {
    const r = await api('/api/cart/checkout', { method: 'POST', body: JSON.stringify({}) });
    if (r.error) return alert(r.error);
    await loadCart(); refreshAll(); alert('Thank you! Order placed.');
  });
}

async function loadProducts() {
  const items = await api('/api/products');
  const grid = $('#productGrid'); grid.innerHTML = '';
  items.forEach(p => {
    const li = document.createElement('li');
    li.className = 'card';
    const img = (p.photos && p.photos[0]) || 'https://images.unsplash.com/photo-1521572267360-ee0c2909d518?q=80&w=800';
    li.innerHTML = `
      <div class="photo">
        ${p.badge ? `<span class="badge">${p.badge}</span>` : ''}
        <img src="${img}" alt="${p.name}" />
      </div>
      <div class="meta">
        <div class="name">${p.name}</div>
        <div class="desc">${p.description || ''}</div>
        <div class="row">
          <span class="price">$${p.price}</span>
          <button class="buy">Add to cart</button>
        </div>
        <div class="desc">Stock: ${p.stock}</div>
      </div>`;
    li.querySelector('.buy').addEventListener('click', async () => {
      if (!state.user) { showAuth('register'); return; }
      const r = await api('/api/cart/add', { method: 'POST', body: JSON.stringify({ productId: p.id, qty: 1 }) });
      if (r.error) return alert(r.error);
      state.cart = r; refreshCartCount();
    });
    grid.appendChild(li);
  });
}

async function loadStories() {
  const items = await api('/api/stories');
  const ul = $('#storyList'); ul.innerHTML = '';
  items.forEach(s => {
    const li = document.createElement('li');
    li.className = 'card story';
    const img = (s.media && s.media[0]) || 'https://images.unsplash.com/photo-1558769132-cb1aea458c5e?q=80&w=800';
    li.innerHTML = `
      <div class="photo">
        <img src="${img}" alt="${s.title}" />
      </div>
      <div class="meta">
        <div class="name">${s.title}</div>
        <div class="desc">${s.content}</div>
      </div>`;
    ul.appendChild(li);
  });
}

async function loadCampaigns() {
  const items = await api('/api/campaigns');
  const grid = $('#campaignList'); grid.innerHTML = '';
  items.forEach(c => {
    const li = document.createElement('li');
    li.className = 'card campaign';
    const pct = Math.min(100, Math.round((c.raised_amount / c.target_amount) * 100));
    const img = (c.photos && c.photos[0]) || 'https://images.unsplash.com/photo-1558769132-cb1aea458c5e?q=80&w=800';
    li.innerHTML = `
      <div class="photo">
        <img src="${img}" alt="${c.title}" />
      </div>
      <div class="meta">
        <div class="name">${c.title}</div>
        <div class="desc">${c.description}</div>
        <div class="desc">Raised $${c.raised_amount} of $${c.target_amount}</div>
        <div class="progress"><span style="width:${pct}%"></span></div>
        <div class="row" style="margin-top:8px">
          <button class="buy">Donate $10</button>
        </div>
      </div>`;
    li.querySelector('.buy').addEventListener('click', async () => {
      if (!state.user) { showAuth('register'); return; }
      const r = await api('/api/donate', { method: 'POST', body: JSON.stringify({ campaignId: c.id, amount: 10 }) });
      if (r.error) return alert(r.error);
      refreshAll();
    });
    grid.appendChild(li);
  });
}

async function loadCart() {
  if (!state.user) { state.cart = []; refreshCartCount(); return; }
  const r = await api('/api/cart'); state.cart = r || [];
  const ul = $('#cartList'); ul.innerHTML = '';
  for (const line of state.cart) {
    const p = await findProduct(line.productId);
    const li = document.createElement('li');
    li.innerHTML = `${p.name} × ${line.qty} — $${p.price * line.qty} <button data-id="${p.id}" class="ghost">Remove</button>`;
    li.querySelector('button').addEventListener('click', async e => {
      const id = e.target.dataset.id;
      const rr = await api('/api/cart/remove', { method: 'POST', body: JSON.stringify({ productId: id }) });
      state.cart = rr || []; loadCart(); refreshCartCount();
    });
    ul.appendChild(li);
  }
  refreshCartCount();
}

function refreshCartCount() {
  const count = state.cart.reduce((n, i) => n + i.qty, 0);
  $('#cartCount').textContent = count;
}

async function findProduct(id) {
  const items = await api('/api/products');
  return items.find(p => p.id === id) || { name: id, price: 0 };
}

function refreshAll() { loadProducts(); loadStories(); loadCampaigns(); }

bindGlobals();
bindForms();
toggleRoleTabs();
refreshAll();