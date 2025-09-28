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

// Show auth modal with login form by default
function showAuth(mode = 'login') {
    const loginCard = document.querySelector('#loginCard');
    const signupCard = document.querySelector('#signupCard');
    
    // Hide both cards first
    loginCard?.classList.remove('active');
    signupCard?.classList.remove('active');
    
    // Show the modal
    $('#authModal').style.display = 'flex';
    
    // Show the appropriate card
    if (mode === 'signup') {
      signupCard?.classList.add('active');
      setTimeout(() => {
        $('#registerForm').querySelector('input[name="name"]')?.focus();
      }, 100);
    } else {
      loginCard?.classList.add('active');
      setTimeout(() => {
        $('#loginForm').querySelector('input[name="email"]')?.focus();
      }, 100);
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
  $('#tab-admin').style.display = (state.user?.role === 'Admin') ? 'block' : 'none';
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

  // Open auth on Login view by default
  $('#openAuth').addEventListener('click', () => showAuth('login'));
  $('#closeAuth').addEventListener('click', () => $('#authModal').style.display = 'none');
  $('#logoutBtn').addEventListener('click', logout);

  // Jump links between cards
  $('#gotoSignup')?.addEventListener('click', e => { e.preventDefault(); showAuth('signup'); });
  $('#gotoLogin')?.addEventListener('click', e => { e.preventDefault(); showAuth('login'); });

  $('#openCart').addEventListener('click', async () => {
    if (!state.user) { showAuth('login'); return; }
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
    e.target.reset(); 
    loadMyContent();
    refreshAll();
  });

  $('#storyForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target).entries());
    const r = await api('/api/stories', { method: 'POST', body: JSON.stringify(data) });
    if (r.error) return alert(r.error);
    e.target.reset(); 
    loadMyContent();
    refreshAll();
  });

  $('#campaignForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target).entries());
    data.targetAmount = Number(data.targetAmount);
    const r = await api('/api/campaigns', { method: 'POST', body: JSON.stringify(data) });
    if (r.error) return alert(r.error);
    e.target.reset(); 
    loadMyContent();
    refreshAll();
  });

  $('#checkoutBtn').addEventListener('click', async () => {
    const r = await api('/api/cart/checkout', { method: 'POST', body: JSON.stringify({}) });
    if (r.error) return alert(r.error);
    await loadCart(); refreshAll(); alert('Thank you! Order placed.');
  });

  // Admin panel event listeners
  $('#loadPending')?.addEventListener('click', async () => {
    if (!state.user || state.user.role !== 'Admin') return;
    await loadPendingContent();
  });

  $('#loadAllContent')?.addEventListener('click', async () => {
    if (!state.user || state.user.role !== 'Admin') return;
    await loadAllContent();
  });

  // NGO story form
  $('#storyFormNGO')?.addEventListener('submit', async e => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target).entries());
    const r = await api('/api/stories', { method: 'POST', body: JSON.stringify(data) });
    if (r.error) return alert(r.error);
    e.target.reset(); 
    loadMyContent();
    refreshAll();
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
      if (!state.user) { showAuth('login'); return; }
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
      if (!state.user) { showAuth('login'); return; }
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

function refreshAll() { 
  loadProducts(); 
  loadStories(); 
  loadCampaigns(); 
  loadMyContent();
}

// Load user's own content
async function loadMyContent() {
  if (!state.user) return;
  
  try {
    const [products, stories, campaigns] = await Promise.all([
      api('/api/admin/products'),
      api('/api/admin/stories'),
      api('/api/admin/campaigns')
    ]);
    
    // Filter to only user's content
    const myProducts = products.filter(p => p.creator_id === state.user.id);
    const myStories = stories.filter(s => s.author_id === state.user.id);
    const myCampaigns = campaigns.filter(c => c.creator_id === state.user.id);
    
    const allMyContent = [
      ...myProducts.map(p => ({ ...p, type: 'product' })),
      ...myStories.map(s => ({ ...s, type: 'story' })),
      ...myCampaigns.map(c => ({ ...c, type: 'campaign' }))
    ].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    
    // Update both weaver and NGO content areas
    const weaverContainer = $('#myContent');
    const ngoContainer = $('#myContentNGO');
    
    if (weaverContainer) {
      weaverContainer.innerHTML = '';
      if (allMyContent.length === 0) {
        weaverContainer.innerHTML = '<p class="muted">No content created yet.</p>';
      } else {
        allMyContent.forEach(item => {
          const div = document.createElement('div');
          div.className = `my-content-item ${item.status}`;
          div.innerHTML = `
            <div class="my-content-info">
              <h4>${item.title || item.name}</h4>
              <p>${item.type.toUpperCase()} • ${item.status}</p>
            </div>
            <div class="my-content-actions">
              <button class="delete" data-type="${item.type}" data-id="${item.id}">Delete</button>
            </div>
          `;
          
          div.querySelector('.delete').addEventListener('click', async (e) => {
            if (confirm('Are you sure you want to delete this content?')) {
              await deleteContent(item.type, item.id);
              loadMyContent(); // Refresh
            }
          });
          
          weaverContainer.appendChild(div);
        });
      }
    }
    
    if (ngoContainer) {
      ngoContainer.innerHTML = '';
      if (allMyContent.length === 0) {
        ngoContainer.innerHTML = '<p class="muted">No content created yet.</p>';
      } else {
        allMyContent.forEach(item => {
          const div = document.createElement('div');
          div.className = `my-content-item ${item.status}`;
          div.innerHTML = `
            <div class="my-content-info">
              <h4>${item.title || item.name}</h4>
              <p>${item.type.toUpperCase()} • ${item.status}</p>
            </div>
            <div class="my-content-actions">
              <button class="delete" data-type="${item.type}" data-id="${item.id}">Delete</button>
            </div>
          `;
          
          div.querySelector('.delete').addEventListener('click', async (e) => {
            if (confirm('Are you sure you want to delete this content?')) {
              await deleteContent(item.type, item.id);
              loadMyContent(); // Refresh
            }
          });
          
          ngoContainer.appendChild(div);
        });
      }
    }
  } catch (error) {
    console.error('Error loading my content:', error);
  }
}

// Admin functions
async function loadPendingContent() {
  try {
    const items = await api('/api/admin/pending');
    const container = $('#adminContent');
    container.innerHTML = '';
    
    if (items.length === 0) {
      container.innerHTML = '<p class="muted">No pending content to review.</p>';
      return;
    }
    
    items.forEach(item => {
      const div = document.createElement('div');
      div.className = `admin-item ${item.status}`;
      div.innerHTML = `
        <div class="admin-item-header">
          <span class="admin-item-type">${item.type}</span>
          <span class="admin-item-status ${item.status}">${item.status}</span>
        </div>
        <h4>${item.title}</h4>
        <p>${item.description || ''}</p>
        <div class="admin-item-actions">
          <button class="approve" data-type="${item.type}" data-id="${item.id}">Approve</button>
          <button class="reject" data-type="${item.type}" data-id="${item.id}">Reject</button>
          <button class="delete" data-type="${item.type}" data-id="${item.id}">Delete</button>
        </div>
      `;
      
      // Add event listeners
      div.querySelector('.approve').addEventListener('click', async (e) => {
        await validateContent(item.type, item.id, 'approved');
        loadPendingContent(); // Refresh
      });
      
      div.querySelector('.reject').addEventListener('click', async (e) => {
        await validateContent(item.type, item.id, 'rejected');
        loadPendingContent(); // Refresh
      });
      
      div.querySelector('.delete').addEventListener('click', async (e) => {
        if (confirm('Are you sure you want to delete this content? This action cannot be undone.')) {
          await deleteContent(item.type, item.id);
          loadPendingContent(); // Refresh
        }
      });
      
      container.appendChild(div);
    });
  } catch (error) {
    console.error('Error loading pending content:', error);
    alert('Error loading pending content');
  }
}

async function loadAllContent() {
  try {
    const [products, stories, campaigns] = await Promise.all([
      api('/api/admin/products'),
      api('/api/admin/stories'),
      api('/api/admin/campaigns')
    ]);
    
    const container = $('#adminContent');
    container.innerHTML = '';
    
    const allContent = [
      ...products.map(p => ({ ...p, type: 'product' })),
      ...stories.map(s => ({ ...s, type: 'story' })),
      ...campaigns.map(c => ({ ...c, type: 'campaign' }))
    ].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    
    allContent.forEach(item => {
      const div = document.createElement('div');
      div.className = `admin-item ${item.status}`;
      div.innerHTML = `
        <div class="admin-item-header">
          <span class="admin-item-type">${item.type}</span>
          <span class="admin-item-status ${item.status}">${item.status}</span>
        </div>
        <h4>${item.title || item.name}</h4>
        <p>${item.description || item.content || ''}</p>
        <div class="admin-item-actions">
          ${item.status === 'pending' ? `
            <button class="approve" data-type="${item.type}" data-id="${item.id}">Approve</button>
            <button class="reject" data-type="${item.type}" data-id="${item.id}">Reject</button>
          ` : ''}
          <button class="delete" data-type="${item.type}" data-id="${item.id}">Delete</button>
        </div>
      `;
      
      // Add event listeners for pending items
      if (item.status === 'pending') {
        div.querySelector('.approve').addEventListener('click', async (e) => {
          await validateContent(item.type, item.id, 'approved');
          loadAllContent(); // Refresh
        });
        
        div.querySelector('.reject').addEventListener('click', async (e) => {
          await validateContent(item.type, item.id, 'rejected');
          loadAllContent(); // Refresh
        });
      }
      
      // Add delete event listener for all items
      div.querySelector('.delete').addEventListener('click', async (e) => {
        if (confirm('Are you sure you want to delete this content? This action cannot be undone.')) {
          await deleteContent(item.type, item.id);
          loadAllContent(); // Refresh
        }
      });
      
      container.appendChild(div);
    });
  } catch (error) {
    console.error('Error loading all content:', error);
    alert('Error loading all content');
  }
}

async function validateContent(type, id, status) {
  try {
    const r = await api('/api/admin/validate', { 
      method: 'POST', 
      body: JSON.stringify({ type, id, status }) 
    });
    if (r.error) return alert(r.error);
    alert(`Content ${status} successfully!`);
  } catch (error) {
    console.error('Error validating content:', error);
    alert('Error validating content');
  }
}

async function deleteContent(type, id) {
  try {
    const endpoint = type === 'product' ? `/api/products/${id}` : 
                    type === 'story' ? `/api/stories/${id}` : 
                    `/api/campaigns/${id}`;
    
    const r = await api(endpoint, { method: 'DELETE' });
    if (r.error) return alert(r.error);
    alert('Content deleted successfully!');
  } catch (error) {
    console.error('Error deleting content:', error);
    alert('Error deleting content');
  }
}

bindGlobals();
bindForms();
toggleRoleTabs();
refreshAll();