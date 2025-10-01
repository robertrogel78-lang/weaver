const state = { token: null, user: null, cart: [], products: [], address: null };

const DEFAULT_ADDRESS = {
  name: 'John Doe',
  address: 'Lobby - North Building, Flair Towers, Reliance cor Pines St Highway Hills, Mandaluyong City, Metro Manila, Metro Manila, 1550',
  phone: '+63 912 345 6789'
};

function loadSavedAddress() {
  try {
    const raw = localStorage.getItem('checkoutAddress');
    state.address = raw ? JSON.parse(raw) : { ...DEFAULT_ADDRESS };
  } catch {
    state.address = { ...DEFAULT_ADDRESS };
  }
}

function saveAddress(addr) {
  state.address = addr;
  try { localStorage.setItem('checkoutAddress', JSON.stringify(addr)); } catch {}
}

function renderCheckoutAddress() {
  const nameEl = document.querySelector('.address-name');
  const detailsEl = document.querySelector('.address-details');
  const phoneEl = document.querySelector('.address-phone');
  if (!state.address) loadSavedAddress();
  if (nameEl) nameEl.textContent = state.address.name || DEFAULT_ADDRESS.name;
  if (detailsEl) detailsEl.textContent = state.address.address || DEFAULT_ADDRESS.address;
  if (phoneEl) phoneEl.textContent = state.address.phone || DEFAULT_ADDRESS.phone;
}

function showAddressModal() {
  loadSavedAddress();
  const modal = document.getElementById('addressModal');
  const form = document.getElementById('addressForm');
  if (form && state.address) {
    form.name.value = state.address.name || '';
    form.address.value = state.address.address || '';
    form.phone.value = state.address.phone || '';
  }
  if (modal) modal.style.display = 'flex';
}

function hideAddressModal() {
  const modal = document.getElementById('addressModal');
  if (modal) modal.style.display = 'none';
}

function bindAddressModal() {
  const closeBtn = document.getElementById('closeAddress');
  closeBtn?.addEventListener('click', hideAddressModal);

  const form = document.getElementById('addressForm');
  form?.addEventListener('submit', e => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form).entries());
    const updated = {
      name: (data.name || '').toString().trim(),
      address: (data.address || '').toString().trim(),
      phone: (data.phone || '').toString().trim()
    };
    saveAddress(updated);
    renderCheckoutAddress();
    hideAddressModal();
    showToast('Address saved');
  });
}

// Hook the pencil button to open modal instead of prompts
function openAddressEditor() {
  showAddressModal();
}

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

// Toast notification function
function showToast(message, type = 'success') {
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;
  document.body.appendChild(toast);
  
  setTimeout(() => toast.classList.add('show'), 100);
  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => document.body.removeChild(toast), 300);
  }, 3000);
}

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

  // Load saved address early
  loadSavedAddress();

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
    $('#cartDrawer .sheet').classList.add('cart-drawer-open');
  });
  $('#closeCart').addEventListener('click', () => {
    $('#cartDrawer .sheet').addEventListener('animationend', () => {}, { once: true });
    $('#cartDrawer .sheet').classList.add('cart-drawer-close');
    setTimeout(() => {
      $('#cartDrawer').style.display = 'none';
      $('#cartDrawer .sheet').classList.remove('cart-drawer-close');
    }, 300);
  });
  $('#continueShopping').addEventListener('click', () => {
    $('#cartDrawer .sheet').classList.add('cart-drawer-close');
    setTimeout(() => {
      $('#cartDrawer').style.display = 'none';
      $('#cartDrawer .sheet').classList.remove('cart-drawer-close');
      showTab('shop');
    }, 300);
  });

  // Checkout page event listeners
  $('#backToCart').addEventListener('click', () => {
    hideCheckoutPage();
  });

  // Address edit button
  document.querySelector('.edit-btn')?.addEventListener('click', openAddressEditor);

  $('#placeOrder').addEventListener('click', async () => {
    await processOrder();
  });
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
    if (data.media) {
      data.media = data.media.split(',').map(s => s.trim()).filter(Boolean);
    }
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
    if (state.cart.length === 0) {
      showToast('Your cart is empty!', 'error');
      return;
    }
    
    // Ensure products are loaded for checkout rendering
    if (!state.products || state.products.length === 0) {
      await loadProducts();
    }

    // Close the cart drawer before navigating to checkout
    const drawer = document.getElementById('cartDrawer');
    const drawerSheet = drawer?.querySelector('.sheet');
    if (drawer && drawerSheet) {
      drawerSheet.classList.add('cart-drawer-close');
      setTimeout(() => {
        drawer.style.display = 'none';
        drawerSheet.classList.remove('cart-drawer-close');
        // Show checkout page
        showCheckoutPage();
      }, 300);
    } else {
      // Fallback: show checkout page directly
      showCheckoutPage();
    }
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
    if (data.media) {
      data.media = data.media.split(',').map(s => s.trim()).filter(Boolean);
    }
    const r = await api('/api/stories', { method: 'POST', body: JSON.stringify(data) });
    if (r.error) return alert(r.error);
    e.target.reset(); 
    loadMyContent();
    refreshAll();
  });
}

async function loadProducts() {
  const items = await api('/api/products');
  state.products = items; // Store products in state for cart functionality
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
          <span class="price">₱${p.price.toLocaleString()}</span>
          <button class="buy">Add to cart</button>
        </div>
        <div class="desc">Stock: ${p.stock}</div>
      </div>`;
    li.querySelector('.buy').addEventListener('click', async () => {
      if (!state.user) { showAuth('login'); return; }
      
      // Add animation to button
      const btn = li.querySelector('.buy');
      btn.classList.add('add-to-cart-animation');
      setTimeout(() => btn.classList.remove('add-to-cart-animation'), 300);
      
      const r = await api('/api/cart/add', { method: 'POST', body: JSON.stringify({ productId: p.id, qty: 1 }) });
      if (r.error) return showToast(r.error, 'error');
      
      state.cart = r; 
      refreshCartCount();
      showToast(`${p.name} added to cart!`);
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

    const firstMedia = (s.media && s.media[0]) || '';
    const isYouTube = /^(https?:\/\/)?(www\.)?(youtube\.com|youtu\.be)\//i.test(firstMedia);
    let mediaHtml = '';
    if (isYouTube) {
      try {
        const url = new URL(firstMedia);
        let videoId = '';
        if (url.hostname.includes('youtu.be')) {
          videoId = url.pathname.slice(1);
        } else if (url.pathname.startsWith('/watch')) {
          videoId = url.searchParams.get('v') || '';
        } else if (url.pathname.startsWith('/shorts/')) {
          videoId = url.pathname.split('/shorts/')[1]?.split('/')[0] || '';
        } else if (url.pathname.startsWith('/embed/')) {
          videoId = url.pathname.split('/embed/')[1] || '';
        }
        if (videoId) {
          mediaHtml = `<iframe src="https://www.youtube.com/embed/${videoId}" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen style="width:100%;height:100%"></iframe>`;
        }
      } catch {}
    }
    if (!mediaHtml) {
      const img = firstMedia || 'https://images.unsplash.com/photo-1558769132-cb1aea458c5e?q=80&w=800';
      mediaHtml = `<img src="${img}" alt="${s.title}" />`;
    }

    li.innerHTML = `
      <div class="photo">
        ${mediaHtml}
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
        <div class="desc">Raised ₱${c.raised_amount.toLocaleString()} of ₱${c.target_amount.toLocaleString()}</div>
        <div class="progress"><span style="width:${pct}%"></span></div>
        <div class="row" style="margin-top:8px">
          <button class="buy">Donate ₱500</button>
        </div>
      </div>`;
    li.querySelector('.buy').addEventListener('click', async () => {
      if (!state.user) { showAuth('login'); return; }
      const r = await api('/api/donate', { method: 'POST', body: JSON.stringify({ campaignId: c.id, amount: 500 }) });
      if (r.error) return alert(r.error);
      refreshAll();
    });
    grid.appendChild(li);
  });
}

async function loadCart() {
  if (!state.user) { 
    state.cart = []; 
    refreshCartCount(); 
    updateCartUI();
    return; 
  }
  
  const r = await api('/api/cart'); 
  state.cart = r || [];
  updateCartUI();
  refreshCartCount();
}

function updateCartUI() {
  const cartList = $('#cartList');
  const emptyCart = $('#emptyCart');
  const cartSummary = $('#cartSummary');
  const cartItemCount = $('#cartItemCount');
  
  // Clear existing content
  cartList.innerHTML = '';
  
  if (state.cart.length === 0) {
    emptyCart.style.display = 'block';
    cartSummary.style.display = 'none';
    cartItemCount.textContent = '0';
    return;
  }
  
  emptyCart.style.display = 'none';
  cartSummary.style.display = 'block';
  cartItemCount.textContent = state.cart.length;
  
  let subtotal = 0;
  
  state.cart.forEach(cartItem => {
    const product = state.products.find(p => p.id === cartItem.productId);
    if (!product) return;
    
    const itemTotal = product.price * cartItem.qty;
    subtotal += itemTotal;
    
    const li = document.createElement('li');
    li.className = 'cart-item';
    li.innerHTML = `
      <img src="${product.photos?.[0] || 'https://images.unsplash.com/photo-1521572267360-ee0c2909d518?q=80&w=800'}" 
           alt="${product.name}" class="cart-item-image">
      <div class="cart-item-details">
        <div class="cart-item-name">${product.name}</div>
        <div class="cart-item-price">₱${product.price.toLocaleString()} each</div>
        <div class="cart-item-controls">
          <div class="quantity-controls">
            <button class="quantity-btn" data-action="decrease" data-id="${product.id}">-</button>
            <input type="number" class="quantity-input" value="${cartItem.qty}" min="1" max="${product.stock}" data-id="${product.id}">
            <button class="quantity-btn" data-action="increase" data-id="${product.id}">+</button>
          </div>
          <button class="cart-item-remove" data-id="${product.id}">Remove</button>
        </div>
      </div>
      <div class="cart-item-total">
        <strong>₱${itemTotal.toLocaleString()}</strong>
      </div>
    `;
    
    // Add event listeners
    li.querySelector('[data-action="decrease"]').addEventListener('click', (e) => {
      updateCartQuantity(product.id, Math.max(1, cartItem.qty - 1));
    });
    
    li.querySelector('[data-action="increase"]').addEventListener('click', (e) => {
      updateCartQuantity(product.id, Math.min(product.stock, cartItem.qty + 1));
    });
    
    li.querySelector('.quantity-input').addEventListener('change', (e) => {
      const newQty = Math.max(1, Math.min(product.stock, parseInt(e.target.value) || 1));
      updateCartQuantity(product.id, newQty);
    });
    
    li.querySelector('.cart-item-remove').addEventListener('click', (e) => {
      removeFromCart(product.id);
    });
    
    cartList.appendChild(li);
  });
  
  // Update summary
  const shipping = subtotal > 2000 ? 0 : 150; // Free shipping over ₱2000
  const total = subtotal + shipping;
  
  $('#cartSubtotal').textContent = `₱${subtotal.toLocaleString()}`;
  $('#cartShipping').textContent = shipping === 0 ? 'FREE' : `₱${shipping.toLocaleString()}`;
  $('#cartTotal').textContent = `₱${total.toLocaleString()}`;
}

async function updateCartQuantity(productId, newQty) {
  if (newQty < 1) return;
  
  const r = await api('/api/cart/add', { 
    method: 'POST', 
    body: JSON.stringify({ productId, qty: newQty }) 
  });
  
  if (r.error) return showToast(r.error, 'error');
  
  state.cart = r;
  updateCartUI();
  refreshCartCount();
}

async function removeFromCart(productId) {
  const r = await api('/api/cart/remove', { 
    method: 'POST', 
    body: JSON.stringify({ productId }) 
  });
  
  if (r.error) return showToast(r.error, 'error');
  
  state.cart = r || [];
  updateCartUI();
  refreshCartCount();
  showToast('Item removed from cart');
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

// Checkout page functions
function showCheckoutPage() {
  // Show checkout page overlay
  $('#checkout-page').style.display = 'flex';
  
  // Render address
  renderCheckoutAddress();
  
  // Ensure the edit button opens the modal (bind once)
  const editBtn = document.querySelector('.edit-btn');
  if (editBtn && !editBtn.dataset.bound) {
    editBtn.addEventListener('click', openAddressEditor);
    editBtn.dataset.bound = '1';
  }
  
  // Populate checkout items
  populateCheckoutItems();
  updateCheckoutTotals();
  
  // Add shipping option event listeners
  addShippingOptionListeners();
}

function hideCheckoutPage() {
  // Hide checkout page overlay
  $('#checkout-page').style.display = 'none';
}

function populateCheckoutItems() {
  const checkoutItems = $('#checkout-items');
  checkoutItems.innerHTML = '';
  
  state.cart.forEach(cartItem => {
    const product = state.products.find(p => p.id === cartItem.productId);
    if (!product) return;
    
    const itemDiv = document.createElement('div');
    itemDiv.className = 'order-item';
    itemDiv.innerHTML = `
      <img src="${product.photos?.[0] || 'https://images.unsplash.com/photo-1521572267360-ee0c2909d518?q=80&w=800'}" 
           alt="${product.name}" class="order-item-image">
      <div class="order-item-details">
        <div class="order-item-name">${product.name}</div>
        <div class="order-item-variation">Traditional Handwoven</div>
        <div class="order-item-price">₱${product.price.toLocaleString()}</div>
        <div class="order-item-quantity">x${cartItem.qty}</div>
      </div>
    `;
    
    checkoutItems.appendChild(itemDiv);
  });
}

function updateCheckoutTotals() {
  let subtotal = 0;
  
  state.cart.forEach(cartItem => {
    const product = state.products.find(p => p.id === cartItem.productId);
    if (product) {
      subtotal += product.price * cartItem.qty;
    }
  });
  
  // Determine selected shipping option price (default ₱150)
  const selectedOption = document.querySelector('.shipping-option.selected');
  let shipping = 150;
  if (selectedOption) {
    const txt = selectedOption.querySelector('.shipping-price')?.textContent || '₱150';
    const parsed = parseInt((txt || '').replace(/[^0-9]/g, ''));
    if (!isNaN(parsed)) shipping = parsed;
  }
  
  // Free shipping threshold
  if (subtotal > 2000) shipping = 0;
  
  const total = subtotal + shipping;
  
  $('#checkout-subtotal').textContent = `₱${subtotal.toLocaleString()}`;
  $('#checkout-shipping').textContent = shipping === 0 ? 'FREE' : `₱${shipping.toLocaleString()}`;
  $('#checkout-total').textContent = `₱${total.toLocaleString()}`;
  $('#footer-total').textContent = `₱${total.toLocaleString()}`;
}

function addShippingOptionListeners() {
  const shippingOptions = document.querySelectorAll('.shipping-option');
  
  shippingOptions.forEach(option => {
    option.addEventListener('click', () => {
      // Remove selected class from all options
      shippingOptions.forEach(opt => opt.classList.remove('selected'));
      
      // Add selected class to clicked option
      option.classList.add('selected');
      
      // Recalculate totals to reflect selection
      updateCheckoutTotals();
    });
  });
}

async function processOrder() {
  const btn = $('#placeOrder');
  const originalText = btn.textContent;
  
  // Show loading state
  btn.textContent = 'Processing...';
  btn.disabled = true;
  
  try {
    const r = await api('/api/cart/checkout', { method: 'POST', body: JSON.stringify({}) });
    
    if (r.error) {
      showToast(r.error, 'error');
      return;
    }
    
    // Success - show confirmation
    showToast('Order placed successfully! Thank you for your purchase.', 'success');
    
    // Hide checkout page and refresh
    hideCheckoutPage();
    await loadCart();
    refreshAll();
    
  } catch (error) {
    showToast('Order failed. Please try again.', 'error');
  } finally {
    btn.textContent = originalText;
    btn.disabled = false;
  }
}

bindGlobals();
bindForms();
bindAddressModal();
toggleRoleTabs();
refreshAll();