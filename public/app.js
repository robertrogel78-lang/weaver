const state = { token: null, user: null, cart: [], products: [], address: null, notifications: [], unreadCount: 0 };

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
  $('#openNotifications').style.display = user ? 'inline-block' : 'none';
  refreshCartCount();
  toggleRoleTabs();
  if (user) {
    loadNotifications();
  } else {
    state.notifications = [];
    state.unreadCount = 0;
    updateNotificationUI();
  }
}

function toggleRoleTabs() {
  $('#tab-orders').style.display = (state.user?.role === 'Customer') ? 'block' : 'none';
  $('#tab-weaver').style.display = (state.user?.role === 'Weaver') ? 'block' : 'none';
  $('#tab-ngo').style.display = (state.user?.role === 'NGO') ? 'block' : 'none';
  $('#tab-admin').style.display = (state.user?.role === 'Admin') ? 'block' : 'none';
}


async function login(email, password) {
  const res = await api('/api/login', { method: 'POST', body: JSON.stringify({ email, password }) });
  if (res.error) {
    if (res.requiresVerification) {
      showVerificationPage(res.email);
      return;
    }
    if (res.pendingApproval) {
      alert('Your account is pending admin approval. You will receive an email when approved.');
      return;
    }
    if (res.accountSuspended) {
      alert('Your account has been suspended or rejected. Please contact support.');
      return;
    }
    return alert(res.error);
  }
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

  // Notification event listeners
  $('#openNotifications').addEventListener('click', async () => {
    if (!state.user) { showAuth('login'); return; }
    await loadNotifications();
    $('#notificationsDrawer').style.display = 'flex';
    $('#notificationsDrawer .sheet').classList.add('cart-drawer-open');
  });

  $('#closeNotifications').addEventListener('click', () => {
    $('#notificationsDrawer .sheet').addEventListener('animationend', () => {}, { once: true });
    $('#notificationsDrawer .sheet').classList.add('cart-drawer-close');
    setTimeout(() => {
      $('#notificationsDrawer').style.display = 'none';
      $('#notificationsDrawer .sheet').classList.remove('cart-drawer-close');
    }, 300);
  });

  $('#markAllRead').addEventListener('click', async () => {
    if (!state.user) return;
    try {
      await api('/api/notifications/read-all', { method: 'POST' });
      await loadNotifications();
      showToast('All notifications marked as read');
    } catch (error) {
      console.error('Error marking notifications as read:', error);
    }
  });

  // Order management event listeners
  $('#loadOrders')?.addEventListener('click', async () => {
    if (!state.user || state.user.role !== 'Admin') return;
    await loadAdminOrders();
  });

  // Admin approval event listeners
  $('#loadPendingApprovals')?.addEventListener('click', async () => {
    if (!state.user || state.user.role !== 'Admin') return;
    await loadPendingApprovals();
  });

  // Terms and conditions modal
  $('#viewTerms')?.addEventListener('click', e => {
    e.preventDefault();
    $('#termsModal').style.display = 'flex';
  });

  $('#closeTerms')?.addEventListener('click', () => {
    $('#termsModal').style.display = 'none';
  });

  // Email verification page
  $('#resendVerification')?.addEventListener('click', async () => {
    const email = $('#verification-email').textContent;
    try {
      await api('/api/resend-verification', { 
        method: 'POST', 
        body: JSON.stringify({ email }) 
      });
      showToast('Verification email sent');
    } catch (error) {
      showToast('Error sending verification email', 'error');
    }
  });

  $('#changeEmail')?.addEventListener('click', () => {
    hideVerificationPage();
    showAuth('signup');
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
    
    // Show verification page if required
    if (res.requiresVerification) {
      showVerificationPage(res.email);
    } else {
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
    }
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
    // Get shipping method
    const selectedShipping = document.querySelector('.shipping-option.selected');
    const shippingMethod = selectedShipping ? selectedShipping.querySelector('.shipping-name').textContent : 'Standard Local';
    
    // Get message
    const messageInput = document.querySelector('.message-input');
    const message = messageInput ? messageInput.value : '';
    
    // Prepare order data
    const orderData = {
      cart: state.cart,
      shippingAddress: state.address,
      shippingMethod: shippingMethod,
      message: message
    };
    
    const r = await api('/api/orders', { method: 'POST', body: JSON.stringify(orderData) });
    
    if (r.error) {
      showToast(r.error, 'error');
      return;
    }
    
    // Success - show confirmation with order number
    showToast(`Order placed successfully! Order #${r.order.order_number}`, 'success');
    
    // Hide checkout page and refresh
    hideCheckoutPage();
    await loadCart();
    refreshAll();
    
  } catch (error) {
    console.error('Order processing error:', error);
    showToast('Order failed. Please try again.', 'error');
  } finally {
    btn.textContent = originalText;
    btn.disabled = false;
  }
}

// Notification functions
async function loadNotifications() {
  if (!state.user) return;
  
  try {
    const notifications = await api('/api/notifications');
    state.notifications = notifications || [];
    state.unreadCount = state.notifications.filter(n => !n.is_read).length;
    updateNotificationUI();
  } catch (error) {
    console.error('Error loading notifications:', error);
  }
}

function updateNotificationUI() {
  const countEl = $('#notificationCount');
  const itemCountEl = $('#notificationItemCount');
  
  if (countEl) {
    countEl.textContent = state.unreadCount;
    countEl.style.display = state.unreadCount > 0 ? 'inline' : 'none';
  }
  
  if (itemCountEl) {
    itemCountEl.textContent = state.notifications.length;
  }
  
  renderNotifications();
}

function renderNotifications() {
  const notificationsList = $('#notificationsList');
  const emptyNotifications = $('#emptyNotifications');
  
  if (!notificationsList) return;
  
  notificationsList.innerHTML = '';
  
  if (state.notifications.length === 0) {
    emptyNotifications.style.display = 'block';
    return;
  }
  
  emptyNotifications.style.display = 'none';
  
  state.notifications.forEach(notification => {
    const li = document.createElement('li');
    li.className = `notification-item ${notification.is_read ? '' : 'unread'}`;
    
    const iconClass = notification.type === 'approval' ? 'approval' : 'rejection';
    const iconText = notification.type === 'approval' ? '✓' : '✗';
    const timeAgo = getTimeAgo(notification.created_at);
    
    li.innerHTML = `
      <div class="notification-icon ${iconClass}">${iconText}</div>
      <div class="notification-content">
        <div class="notification-title">${notification.title}</div>
        <div class="notification-message">${notification.message}</div>
        <div class="notification-time">${timeAgo}</div>
        <div class="notification-type">${notification.content_type}</div>
      </div>
    `;
    
    // Mark as read when clicked
    li.addEventListener('click', async () => {
      if (!notification.is_read) {
        try {
          await api(`/api/notifications/${notification.id}/read`, { method: 'POST' });
          notification.is_read = 1;
          state.unreadCount = Math.max(0, state.unreadCount - 1);
          updateNotificationUI();
        } catch (error) {
          console.error('Error marking notification as read:', error);
        }
      }
    });
    
    notificationsList.appendChild(li);
  });
}

function getTimeAgo(dateString) {
  const now = new Date();
  const date = new Date(dateString);
  const diffInSeconds = Math.floor((now - date) / 1000);
  
  if (diffInSeconds < 60) return 'Just now';
  if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)}m ago`;
  if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)}h ago`;
  if (diffInSeconds < 604800) return `${Math.floor(diffInSeconds / 86400)}d ago`;
  
  return date.toLocaleDateString();
}

// Update notification count periodically for logged-in users
setInterval(() => {
  if (state.user) {
    loadNotifications();
  }
}, 30000); // Check every 30 seconds

// Order functions
async function loadUserOrders() {
  if (!state.user) return;
  
  try {
    const orders = await api('/api/orders');
    renderUserOrders(orders || []);
  } catch (error) {
    console.error('Error loading user orders:', error);
    const ordersList = $('#ordersList');
    if (ordersList) {
      ordersList.innerHTML = '<div class="loading">Error loading orders. Please try again.</div>';
    }
  }
}

function renderUserOrders(orders) {
  const ordersList = $('#ordersList');
  if (!ordersList) return;
  
  ordersList.innerHTML = '';
  
  if (orders.length === 0) {
    ordersList.innerHTML = `
      <div class="empty-orders">
        <div class="empty-icon">📦</div>
        <h3>No orders yet</h3>
        <p>Your orders will appear here once you make a purchase.</p>
      </div>
    `;
    return;
  }
  
  orders.forEach(order => {
    const orderCard = document.createElement('div');
    orderCard.className = 'order-card';
    
    const orderDate = new Date(order.created_at).toLocaleDateString();
    const statusText = order.status.replace('_', ' ').toUpperCase();
    
    orderCard.innerHTML = `
      <div class="order-header">
        <div>
          <div class="order-number">${order.order_number}</div>
          <div class="order-date">${orderDate}</div>
        </div>
        <div class="order-status ${order.status}">${statusText}</div>
      </div>
      <div class="order-details">
        <div class="order-total">Total: ₱${order.total_amount.toLocaleString()}</div>
        ${order.tracking_number ? `<div class="order-tracking">Tracking: ${order.tracking_number}</div>` : ''}
      </div>
      <div class="order-actions">
        <button class="view-order-details" data-order-id="${order.id}">View Details</button>
      </div>
    `;
    
    // Add event listener for view details
    orderCard.querySelector('.view-order-details').addEventListener('click', () => {
      viewOrderDetails(order.id);
    });
    
    ordersList.appendChild(orderCard);
  });
}

async function viewOrderDetails(orderId) {
  try {
    const orderDetails = await api(`/api/orders/${orderId}`);
    showOrderDetailsModal(orderDetails);
  } catch (error) {
    console.error('Error loading order details:', error);
    showToast('Error loading order details', 'error');
  }
}

function showOrderDetailsModal(order) {
  // Create modal for order details
  const modal = document.createElement('div');
  modal.className = 'modal';
  modal.style.display = 'flex';
  
  const orderDate = new Date(order.created_at).toLocaleDateString();
  const statusText = order.status.replace('_', ' ').toUpperCase();
  
  modal.innerHTML = `
    <div class="sheet" style="width: min(600px, 92%); max-height: 80vh; overflow-y: auto;">
      <div class="sheet-head">
        <strong>Order Details - ${order.order_number}</strong>
        <button class="ghost close-order-modal">✕</button>
      </div>
      <div style="padding: 16px;">
        <div style="display: grid; gap: 16px;">
          <div>
            <h4>Order Information</h4>
            <p><strong>Status:</strong> <span class="order-status ${order.status}">${statusText}</span></p>
            <p><strong>Date:</strong> ${orderDate}</p>
            <p><strong>Total:</strong> ₱${order.total_amount.toLocaleString()}</p>
            ${order.tracking_number ? `<p><strong>Tracking:</strong> ${order.tracking_number}</p>` : ''}
          </div>
          <div>
            <h4>Shipping Address</h4>
            <p>${JSON.parse(order.shipping_address).name}</p>
            <p>${JSON.parse(order.shipping_address).address}</p>
            <p>${JSON.parse(order.shipping_address).phone}</p>
          </div>
          <div>
            <h4>Order Items</h4>
            <div class="order-items">
              ${order.items.map(item => `
                <div class="order-item">
                  <div class="order-item-details">
                    <div class="order-item-name">${item.product_name}</div>
                    <div class="order-item-quantity">Qty: ${item.quantity}</div>
                  </div>
                  <div class="order-item-price">₱${item.total_price.toLocaleString()}</div>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
  
  document.body.appendChild(modal);
  
  // Close modal event listener
  modal.querySelector('.close-order-modal').addEventListener('click', () => {
    document.body.removeChild(modal);
  });
  
  // Close on backdrop click
  modal.addEventListener('click', (e) => {
    if (e.target === modal) {
      document.body.removeChild(modal);
    }
  });
}

async function loadAdminOrders() {
  if (!state.user || state.user.role !== 'Admin') return;
  
  try {
    const orders = await api('/api/admin/orders');
    renderAdminOrders(orders || []);
  } catch (error) {
    console.error('Error loading admin orders:', error);
    const adminOrders = $('#adminOrders');
    if (adminOrders) {
      adminOrders.innerHTML = '<div class="loading">Error loading orders. Please try again.</div>';
    }
  }
}

function renderAdminOrders(orders) {
  const adminOrders = $('#adminOrders');
  if (!adminOrders) return;
  
  adminOrders.innerHTML = '';
  
  if (orders.length === 0) {
    adminOrders.innerHTML = `
      <div class="empty-orders">
        <div class="empty-icon">📦</div>
        <h3>No orders found</h3>
        <p>Orders will appear here once customers make purchases.</p>
      </div>
    `;
    return;
  }
  
  orders.forEach(order => {
    const orderCard = document.createElement('div');
    orderCard.className = 'admin-order-card';
    
    const orderDate = new Date(order.created_at).toLocaleDateString();
    const statusText = order.status.replace('_', ' ').toUpperCase();
    
    orderCard.innerHTML = `
      <div class="admin-order-header">
        <div class="admin-order-info">
          <div class="admin-order-number">${order.order_number}</div>
          <div class="admin-order-customer">Customer ID: ${order.user_id}</div>
          <div class="admin-order-date">${orderDate}</div>
        </div>
        <div class="admin-order-actions">
          <select class="status-select" data-order-id="${order.id}">
            <option value="pending_payment" ${order.status === 'pending_payment' ? 'selected' : ''}>Pending Payment</option>
            <option value="paid" ${order.status === 'paid' ? 'selected' : ''}>Paid</option>
            <option value="shipped" ${order.status === 'shipped' ? 'selected' : ''}>Shipped</option>
            <option value="delivered" ${order.status === 'delivered' ? 'selected' : ''}>Delivered</option>
            <option value="completed" ${order.status === 'completed' ? 'selected' : ''}>Completed</option>
            <option value="cancelled" ${order.status === 'cancelled' ? 'selected' : ''}>Cancelled</option>
          </select>
          <input type="text" class="tracking-input" placeholder="Tracking number" data-order-id="${order.id}" value="${order.tracking_number || ''}">
          <button class="update-status-btn" data-order-id="${order.id}">Update</button>
        </div>
      </div>
      <div class="order-details">
        <div class="order-total">Total: ₱${order.total_amount.toLocaleString()}</div>
        <div class="order-status ${order.status}">${statusText}</div>
      </div>
    `;
    
    // Add event listener for update status
    orderCard.querySelector('.update-status-btn').addEventListener('click', async (e) => {
      const orderId = e.target.dataset.orderId;
      const statusSelect = orderCard.querySelector(`.status-select[data-order-id="${orderId}"]`);
      const trackingInput = orderCard.querySelector(`.tracking-input[data-order-id="${orderId}"]`);
      
      const status = statusSelect.value;
      const trackingNumber = trackingInput.value.trim();
      
      try {
        await api(`/api/admin/orders/${orderId}/status`, {
          method: 'PUT',
          body: JSON.stringify({ status, tracking_number: trackingNumber })
        });
        showToast('Order status updated successfully');
        loadAdminOrders(); // Refresh the list
      } catch (error) {
        console.error('Error updating order status:', error);
        showToast('Error updating order status', 'error');
      }
    });
    
    adminOrders.appendChild(orderCard);
  });
}

// Load orders when orders tab is shown
function showTab(name) {
  $$('.menu li').forEach(li => li.classList.toggle('is-active', li.dataset.tab === name));
  $$('.tab').forEach(t => t.classList.remove('visible'));
  $(`#tab-${name}`).classList.add('visible');
  
  // Load data when switching to specific tabs
  if (name === 'orders' && state.user) {
    loadUserOrders();
  }
  
  // Auto-load pending approvals when admin views admin panel
  if (name === 'admin' && state.user && state.user.role === 'Admin') {
    loadPendingApprovals();
  }
}

// Admin approval functions
async function loadPendingApprovals() {
  if (!state.user || state.user.role !== 'Admin') return;
  
  try {
    const users = await api('/api/admin/pending-approvals');
    renderPendingApprovals(users || []);
  } catch (error) {
    console.error('Error loading pending approvals:', error);
    const adminApprovals = $('#adminApprovals');
    if (adminApprovals) {
      adminApprovals.innerHTML = '<div class="loading">Error loading approvals. Please try again.</div>';
    }
  }
}

function renderPendingApprovals(users) {
  const adminApprovals = $('#adminApprovals');
  if (!adminApprovals) return;
  
  adminApprovals.innerHTML = '';
  
  if (users.length === 0) {
    adminApprovals.innerHTML = `
      <div class="empty-orders">
        <div class="empty-icon">👥</div>
        <h3>No pending approvals</h3>
        <p>All users have been processed.</p>
      </div>
    `;
    return;
  }
  
  users.forEach(user => {
    const userCard = document.createElement('div');
    userCard.className = 'admin-user-card';
    
    const userDate = new Date(user.created_at).toLocaleDateString();
    
    userCard.innerHTML = `
      <div class="admin-user-header">
        <div class="admin-user-info">
          <div class="admin-user-name">${user.name}</div>
          <div class="admin-user-email">${user.email}</div>
          <div class="admin-user-role">${user.role}</div>
          <div class="admin-user-date">Registered: ${userDate}</div>
        </div>
        <div class="admin-user-actions">
          <button class="approve-user-btn" data-user-id="${user.id}">Approve</button>
          <button class="reject-user-btn" data-user-id="${user.id}">Reject</button>
        </div>
      </div>
    `;
    
    // Add event listeners
    userCard.querySelector('.approve-user-btn').addEventListener('click', async (e) => {
      const userId = e.target.dataset.userId;
      await approveUser(userId, 'approve');
    });
    
    userCard.querySelector('.reject-user-btn').addEventListener('click', async (e) => {
      const userId = e.target.dataset.userId;
      await approveUser(userId, 'reject');
    });
    
    adminApprovals.appendChild(userCard);
  });
}

async function approveUser(userId, action) {
  try {
    await api(`/api/admin/approve-user/${userId}`, {
      method: 'POST',
      body: JSON.stringify({ action })
    });
    
    showToast(`User ${action}d successfully`);
    loadPendingApprovals(); // Refresh the list
    
  } catch (error) {
    console.error(`Error ${action}ing user:`, error);
    showToast(`Error ${action}ing user`, 'error');
  }
}

// Email verification page functions
function showVerificationPage(email) {
  $('#verification-email').textContent = email;
  $('#verification-page').style.display = 'flex';
}

function hideVerificationPage() {
  $('#verification-page').style.display = 'none';
}

// Check for email verification token in URL
function checkEmailVerification() {
  const urlParams = new URLSearchParams(window.location.search);
  const token = urlParams.get('token');
  
  if (token) {
    verifyEmailToken(token);
  }
}

async function verifyEmailToken(token) {
  try {
    const res = await api(`/api/verify-email/${token}`);
    
    if (res.verified) {
      showToast(res.message, 'success');
      
      if (res.role === 'Customer') {
        hideVerificationPage();
        showAuth('login');
      } else {
        hideVerificationPage();
        showToast('Your account is pending admin approval. You will receive an email when approved.', 'success');
      }
    } else {
      showToast(res.error || 'Verification failed', 'error');
    }
  } catch (error) {
    showToast('Verification failed. Please try again.', 'error');
  }
}

bindGlobals();
bindForms();
bindAddressModal();
toggleRoleTabs();
refreshAll();
checkEmailVerification();