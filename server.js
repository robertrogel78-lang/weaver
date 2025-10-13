const express = require('express');
const cors = require('cors');
const { nanoid } = require('nanoid');
const bcrypt = require('bcryptjs');
const { initDatabase, dbHelpers } = require('./database');
const emailService = require('./emailService');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// Auth
app.post('/api/register', async (req, res) => {
  try {
    const { name, email, password, role, acceptTerms } = req.body;
    
    // Validation
    if (!name || !email || !password || !role) {
      return res.status(400).json({ error: 'Missing required fields' });
    }
    
    if (!acceptTerms) {
      return res.status(400).json({ error: 'You must accept the terms and conditions' });
    }
    
    if (!['Customer', 'Weaver', 'NGO', 'Admin'].includes(role)) {
      return res.status(400).json({ error: 'Invalid role' });
    }
    
    // Check existing user
    const existingUser = await dbHelpers.findUserByEmail(email);
    if (existingUser) {
      return res.status(409).json({ error: 'Email already registered' });
    }
    
    // Create user with pending status
    const user = {
      id: nanoid(),
      role,
      name,
      email,
      password_hash: bcrypt.hashSync(password, 8),
      email_verified: false,
      account_status: 'pending_verification'
    };
    
    await dbHelpers.createUser(user);
    
    // Record terms acceptance
    await dbHelpers.recordTermsAcceptance(user.id, '1.0', req.ip, req.headers['user-agent']);
    
    // Send verification email
    await emailService.sendVerificationEmail(user);
    
    res.status(201).json({
      message: 'Registration successful! Please check your email to verify your account.',
      requiresVerification: true,
      email: user.email
    });
    
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await dbHelpers.findUserByEmail(email);
    
    if (!user || !bcrypt.compareSync(password || '', user.password_hash)) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    
    // Check account status
    if (user.account_status === 'pending_verification') {
      return res.status(403).json({ 
        error: 'Please verify your email address before logging in.',
        requiresVerification: true,
        email: user.email
      });
    }
    
    if (user.account_status === 'pending_approval') {
      return res.status(403).json({ 
        error: 'Your account is pending admin approval. You will receive an email when approved.',
        pendingApproval: true
      });
    }
    
    if (user.account_status === 'suspended' || user.account_status === 'rejected') {
      return res.status(403).json({ 
        error: 'Your account has been suspended or rejected. Please contact support.',
        accountSuspended: true
      });
    }
    
    const token = nanoid();
    await dbHelpers.createSession(token, user.id);
    res.json({ 
      token, 
      user: { id: user.id, name: user.name, email: user.email, role: user.role } 
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/logout', async (req, res) => {
  try {
    const { token } = req.body;
    await dbHelpers.deleteSession(token);
    res.json({ ok: true });
  } catch (error) {
    console.error('Logout error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Email verification endpoints
app.get('/api/verify-email/:token', async (req, res) => {
  try {
    const { token } = req.params;
    const verification = await dbHelpers.findEmailVerification(token);
    
    if (!verification) {
      return res.status(404).json({ error: 'Invalid verification token' });
    }
    
    if (new Date(verification.expires_at) < new Date()) {
      return res.status(400).json({ error: 'Verification token expired' });
    }
    
    // Update user status
    const newStatus = verification.role === 'Customer' ? 'active' : 'pending_approval';
    await dbHelpers.updateUserStatus(verification.user_id, newStatus);
    await dbHelpers.markEmailVerified(verification.user_id);
    
    res.json({
      message: verification.role === 'Customer' 
        ? 'Email verified! You can now login.'
        : 'Email verified! Your account is pending admin approval.',
      verified: true,
      role: verification.role
    });
    
  } catch (error) {
    console.error('Email verification error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Resend verification email
app.post('/api/resend-verification', async (req, res) => {
  try {
    const { email } = req.body;
    const user = await dbHelpers.findUserByEmail(email);
    
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    
    if (user.email_verified) {
      return res.status(400).json({ error: 'Email already verified' });
    }
    
    await emailService.sendVerificationEmail(user);
    res.json({ message: 'Verification email sent' });
    
  } catch (error) {
    console.error('Resend verification error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

async function requireAuth(req, res, next) {
  try {
    const token = req.headers.authorization?.replace('Bearer ', '');
    if (!token) return res.status(401).json({ error: 'Unauthorized' });
    
    const session = await dbHelpers.findSession(token);
    if (!session) return res.status(401).json({ error: 'Unauthorized' });
    
    const user = await dbHelpers.findUserById(session.user_id);
    if (!user) return res.status(401).json({ error: 'User not found' });
    
    req.user = user;
    next();
  } catch (error) {
    console.error('Auth error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

// Cart
app.get('/api/cart', requireAuth, async (req, res) => {
  try {
    const cart = await dbHelpers.getCart(req.user.id);
    res.json(cart);
  } catch (error) {
    console.error('Get cart error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/cart/add', requireAuth, async (req, res) => {
  try {
    const { productId, qty = 1 } = req.body;
    const products = await dbHelpers.getAllProducts();
    const product = products.find(p => p.id === productId);
    if (!product) return res.status(404).json({ error: 'Product not found' });
    
    await dbHelpers.addToCart(req.user.id, productId, qty);
    const cart = await dbHelpers.getCart(req.user.id);
    res.json(cart);
  } catch (error) {
    console.error('Add to cart error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/cart/remove', requireAuth, async (req, res) => {
  try {
    const { productId } = req.body;
    await dbHelpers.removeFromCart(req.user.id, productId);
    const cart = await dbHelpers.getCart(req.user.id);
    res.json(cart);
  } catch (error) {
    console.error('Remove from cart error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/cart/checkout', requireAuth, async (req, res) => {
  try {
    const cart = await dbHelpers.getCart(req.user.id);
    const products = await dbHelpers.getAllProducts();
    
    // Check stock availability
    for (const item of cart) {
      const product = products.find(p => p.id === item.productId);
      if (!product || product.stock < item.qty) {
        return res.status(400).json({ 
          error: `Insufficient stock for ${product?.name || item.productId}` 
        });
      }
    }
    
    // Update stock and clear cart
    for (const item of cart) {
      const product = products.find(p => p.id === item.productId);
      await dbHelpers.updateProduct(item.productId, { 
        stock: product.stock - item.qty 
      });
    }
    
    await dbHelpers.clearCart(req.user.id);
    res.json({ ok: true });
  } catch (error) {
    console.error('Checkout error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Products
app.get('/api/products', async (req, res) => {
  try {
    const products = await dbHelpers.getAllProducts();
    res.json(products);
  } catch (error) {
    console.error('Get products error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/products', requireAuth, async (req, res) => {
  try {
    if (req.user.role !== 'Weaver') return res.status(403).json({ error: 'Only Weavers can upload' });
    
    const { name, description, price, photo } = req.body;
    const product = { 
      id: nanoid(), 
      name, 
      description, 
      price: Number(price), 
      photos: [photo || ''], 
      stock: 10,
      creator_id: req.user.id
    };
    
    await dbHelpers.createProduct(product);
    res.status(201).json(product);
  } catch (error) {
    console.error('Create product error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.put('/api/products/:id', requireAuth, async (req, res) => {
  try {
    if (req.user.role !== 'Weaver') return res.status(403).json({ error: 'Only Weavers can edit' });
    
    const products = await dbHelpers.getAllProducts();
    const product = products.find(p => p.id === req.params.id);
    if (!product) return res.status(404).json({ error: 'Not found' });
    
    await dbHelpers.updateProduct(req.params.id, req.body);
    const updatedProduct = await dbHelpers.getAllProducts();
    const updated = updatedProduct.find(p => p.id === req.params.id);
    res.json(updated);
  } catch (error) {
    console.error('Update product error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Stories
app.get('/api/stories', async (req, res) => {
  try {
    const stories = await dbHelpers.getAllStories();
    res.json(stories);
  } catch (error) {
    console.error('Get stories error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/stories', requireAuth, async (req, res) => {
  try {
    if (!['Weaver', 'NGO'].includes(req.user.role)) {
      return res.status(403).json({ error: 'Only Weavers/NGOs can create stories' });
    }
    
    const { title, content, media } = req.body;
    const story = { 
      id: nanoid(), 
      title, 
      content, 
      media: Array.isArray(media) ? media : (media ? [media] : []), 
      author_id: req.user.id,
      status: 'pending'
    };
    
    await dbHelpers.createStory(story);
    res.status(201).json(story);
  } catch (error) {
    console.error('Create story error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Story validation endpoints (Admin only)
app.get('/api/stories/pending', requireAuth, async (req, res) => {
  try {
    if (req.user.role !== 'Admin') {
      return res.status(403).json({ error: 'Only Admins can view pending stories' });
    }
    
    const stories = await dbHelpers.getPendingStories();
    res.json(stories);
  } catch (error) {
    console.error('Get pending stories error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/stories/:id/validate', requireAuth, async (req, res) => {
  try {
    if (req.user.role !== 'Admin') {
      return res.status(403).json({ error: 'Only Admins can validate stories' });
    }
    
    const { status } = req.body;
    if (!['approved', 'rejected'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status. Must be approved or rejected' });
    }
    
    await dbHelpers.validateStory(req.params.id, status, req.user.id);
    const story = await dbHelpers.getStoryById(req.params.id);
    res.json(story);
  } catch (error) {
    console.error('Validate story error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Campaigns & Donations
app.get('/api/campaigns', async (req, res) => {
  try {
    const campaigns = await dbHelpers.getAllCampaigns();
    res.json(campaigns);
  } catch (error) {
    console.error('Get campaigns error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/campaigns', requireAuth, async (req, res) => {
  try {
    if (req.user.role !== 'NGO') return res.status(403).json({ error: 'Only NGOs can launch' });
    
    const { title, description, targetAmount } = req.body;
    const campaign = { 
      id: nanoid(), 
      title, 
      description, 
      target_amount: Number(targetAmount), 
      creator_id: req.user.id 
    };
    
    await dbHelpers.createCampaign(campaign);
    res.status(201).json(campaign);
  } catch (error) {
    console.error('Create campaign error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/donate', requireAuth, async (req, res) => {
  try {
    if (!['Customer', 'NGO'].includes(req.user.role)) {
      return res.status(403).json({ error: 'Only Customers/NGOs can donate' });
    }
    
    const { campaignId, amount } = req.body;
    const campaigns = await dbHelpers.getAllCampaigns();
    const campaign = campaigns.find(c => c.id === campaignId);
    if (!campaign) return res.status(404).json({ error: 'Campaign not found' });
    
    const donation = { 
      id: nanoid(), 
      amount: Number(amount), 
      donor_id: req.user.id, 
      campaign_id: campaignId 
    };
    
    await dbHelpers.createDonation(donation);
    await dbHelpers.updateCampaignRaised(campaignId, Number(amount));
    
    // Get updated campaign
    const updatedCampaigns = await dbHelpers.getAllCampaigns();
    const updatedCampaign = updatedCampaigns.find(c => c.id === campaignId);
    
    res.json({ ok: true, donation, campaign: updatedCampaign });
  } catch (error) {
    console.error('Donation error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Admin validation endpoints
app.get('/api/admin/pending', requireAuth, async (req, res) => {
  try {
    if (req.user.role !== 'Admin') return res.status(403).json({ error: 'Admin access required' });
    
    const pendingContent = await dbHelpers.getPendingContent();
    res.json(pendingContent);
  } catch (error) {
    console.error('Get pending content error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/admin/validate', requireAuth, async (req, res) => {
  try {
    if (req.user.role !== 'Admin') return res.status(403).json({ error: 'Admin access required' });
    
    const { type, id, status } = req.body;
    if (!['product', 'story', 'campaign'].includes(type)) {
      return res.status(400).json({ error: 'Invalid content type' });
    }
    if (!['approved', 'rejected'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status' });
    }
    
    // Get content details for notification
    let content = null;
    let creatorId = null;
    
    if (type === 'product') {
      content = await dbHelpers.getProductById(id);
      creatorId = content?.creator_id;
    } else if (type === 'story') {
      content = await dbHelpers.getStoryById(id);
      creatorId = content?.author_id;
    } else if (type === 'campaign') {
      content = await dbHelpers.getCampaignById(id);
      creatorId = content?.creator_id;
    }
    
    if (!content) {
      return res.status(404).json({ error: 'Content not found' });
    }
    
    // Validate the content
    await dbHelpers.validateContent(type, id, status, req.user.id);
    
    // Create notification for the content creator
    if (creatorId) {
      const notification = {
        id: nanoid(),
        user_id: creatorId,
        type: status === 'approved' ? 'approval' : 'rejection',
        content_type: type,
        content_id: id,
        title: `${type.charAt(0).toUpperCase() + type.slice(1)} ${status === 'approved' ? 'Approved' : 'Rejected'}`,
        message: `Your ${type} "${content.title || content.name}" has been ${status} by an administrator.`
      };
      
      await dbHelpers.createNotification(notification);
    }
    
    res.json({ ok: true });
  } catch (error) {
    console.error('Validation error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/api/admin/products', requireAuth, async (req, res) => {
  try {
    if (req.user.role !== 'Admin') return res.status(403).json({ error: 'Admin access required' });
    
    const products = await dbHelpers.getAllProductsForAdmin();
    res.json(products);
  } catch (error) {
    console.error('Get admin products error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/api/admin/stories', requireAuth, async (req, res) => {
  try {
    if (req.user.role !== 'Admin') return res.status(403).json({ error: 'Admin access required' });
    
    const stories = await dbHelpers.getAllStoriesForAdmin();
    res.json(stories);
  } catch (error) {
    console.error('Get admin stories error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/api/admin/campaigns', requireAuth, async (req, res) => {
  try {
    if (req.user.role !== 'Admin') return res.status(403).json({ error: 'Admin access required' });
    
    const campaigns = await dbHelpers.getAllCampaignsForAdmin();
    res.json(campaigns);
  } catch (error) {
    console.error('Get admin campaigns error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Admin user approval endpoints
app.get('/api/admin/pending-approvals', requireAuth, async (req, res) => {
  try {
    if (req.user.role !== 'Admin') {
      return res.status(403).json({ error: 'Admin access required' });
    }
    
    const pendingUsers = await dbHelpers.getPendingApprovals();
    res.json(pendingUsers);
    
  } catch (error) {
    console.error('Get pending approvals error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/admin/approve-user/:userId', requireAuth, async (req, res) => {
  try {
    if (req.user.role !== 'Admin') {
      return res.status(403).json({ error: 'Admin access required' });
    }
    
    const { userId } = req.params;
    const { action } = req.body; // 'approve' or 'reject'
    
    if (!['approve', 'reject'].includes(action)) {
      return res.status(400).json({ error: 'Invalid action. Must be approve or reject' });
    }
    
    if (action === 'approve') {
      await dbHelpers.updateUserStatus(userId, 'active');
      await emailService.sendApprovalEmail(userId);
    } else {
      await dbHelpers.updateUserStatus(userId, 'rejected');
      await emailService.sendRejectionEmail(userId);
    }
    
    res.json({ message: `User ${action}d successfully` });
    
  } catch (error) {
    console.error('User approval error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Delete endpoints
app.delete('/api/products/:id', requireAuth, async (req, res) => {
  try {
    const product = await dbHelpers.getProductById(req.params.id);
    if (!product) return res.status(404).json({ error: 'Product not found' });
    
    // Only allow deletion by creator or admin
    if (req.user.role !== 'Admin' && product.creator_id !== req.user.id) {
      return res.status(403).json({ error: 'Not authorized to delete this product' });
    }
    
    await dbHelpers.deleteProduct(req.params.id);
    res.json({ ok: true });
  } catch (error) {
    console.error('Delete product error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.delete('/api/stories/:id', requireAuth, async (req, res) => {
  try {
    const story = await dbHelpers.getStoryById(req.params.id);
    if (!story) return res.status(404).json({ error: 'Story not found' });
    
    // Only allow deletion by creator or admin
    if (req.user.role !== 'Admin' && story.author_id !== req.user.id) {
      return res.status(403).json({ error: 'Not authorized to delete this story' });
    }
    
    await dbHelpers.deleteStory(req.params.id);
    res.json({ ok: true });
  } catch (error) {
    console.error('Delete story error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.delete('/api/campaigns/:id', requireAuth, async (req, res) => {
  try {
    const campaign = await dbHelpers.getCampaignById(req.params.id);
    if (!campaign) return res.status(404).json({ error: 'Campaign not found' });
    
    // Only allow deletion by creator or admin
    if (req.user.role !== 'Admin' && campaign.creator_id !== req.user.id) {
      return res.status(403).json({ error: 'Not authorized to delete this campaign' });
    }
    
    await dbHelpers.deleteCampaign(req.params.id);
    res.json({ ok: true });
  } catch (error) {
    console.error('Delete campaign error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Notification endpoints
app.get('/api/notifications', requireAuth, async (req, res) => {
  try {
    const notifications = await dbHelpers.getUserNotifications(req.user.id);
    res.json(notifications);
  } catch (error) {
    console.error('Get notifications error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/api/notifications/count', requireAuth, async (req, res) => {
  try {
    const count = await dbHelpers.getUnreadNotificationCount(req.user.id);
    res.json({ count });
  } catch (error) {
    console.error('Get notification count error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/notifications/:id/read', requireAuth, async (req, res) => {
  try {
    await dbHelpers.markNotificationAsRead(req.params.id);
    res.json({ ok: true });
  } catch (error) {
    console.error('Mark notification as read error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/notifications/read-all', requireAuth, async (req, res) => {
  try {
    await dbHelpers.markAllNotificationsAsRead(req.user.id);
    res.json({ ok: true });
  } catch (error) {
    console.error('Mark all notifications as read error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Order endpoints
app.get('/api/orders', requireAuth, async (req, res) => {
  try {
    const orders = await dbHelpers.getUserOrders(req.user.id);
    res.json(orders);
  } catch (error) {
    console.error('Get user orders error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/api/orders/:id', requireAuth, async (req, res) => {
  try {
    const order = await dbHelpers.getOrderById(req.params.id);
    if (!order) return res.status(404).json({ error: 'Order not found' });
    
    // Check if user owns the order or is admin
    if (order.user_id !== req.user.id && req.user.role !== 'Admin') {
      return res.status(403).json({ error: 'Not authorized to view this order' });
    }
    
    const orderItems = await dbHelpers.getOrderItems(req.params.id);
    res.json({ ...order, items: orderItems });
  } catch (error) {
    console.error('Get order error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/orders', requireAuth, async (req, res) => {
  try {
    const { cart, shippingAddress, shippingMethod, message } = req.body;
    
    if (!cart || cart.length === 0) {
      return res.status(400).json({ error: 'Cart is empty' });
    }
    
    // Calculate totals
    const products = await dbHelpers.getAllProducts();
    let subtotal = 0;
    const orderItems = [];
    
    for (const cartItem of cart) {
      const product = products.find(p => p.id === cartItem.productId);
      if (!product) {
        return res.status(400).json({ error: `Product ${cartItem.productId} not found` });
      }
      if (product.stock < cartItem.qty) {
        return res.status(400).json({ error: `Insufficient stock for ${product.name}` });
      }
      
      const itemTotal = product.price * cartItem.qty;
      subtotal += itemTotal;
      
      orderItems.push({
        product,
        quantity: cartItem.qty,
        total: itemTotal
      });
    }
    
    const shippingCost = subtotal > 2000 ? 0 : 150;
    const totalAmount = subtotal + shippingCost;
    
    // Create order
    const orderId = nanoid();
    const orderNumber = dbHelpers.generateOrderNumber();
    
    const order = {
      id: orderId,
      user_id: req.user.id,
      order_number: orderNumber,
      subtotal,
      shipping_cost: shippingCost,
      total_amount: totalAmount,
      shipping_address: JSON.stringify(shippingAddress),
      shipping_method: shippingMethod,
      message: message || '',
      payment_method: 'cash_on_delivery'
    };
    
    await dbHelpers.createOrder(order);
    
    // Create order items
    for (const item of orderItems) {
      const orderItem = {
        id: nanoid(),
        order_id: orderId,
        product_id: item.product.id,
        product_name: item.product.name,
        product_price: item.product.price,
        quantity: item.quantity,
        total_price: item.total
      };
      await dbHelpers.createOrderItem(orderItem);
    }
    
    // Update product stock
    for (const item of orderItems) {
      await dbHelpers.updateProduct(item.product.id, {
        stock: item.product.stock - item.quantity
      });
    }
    
    // Clear user's cart
    await dbHelpers.clearCart(req.user.id);
    
    res.status(201).json({ 
      order: { ...order, items: orderItems },
      message: 'Order created successfully'
    });
  } catch (error) {
    console.error('Create order error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Admin order management endpoints
app.get('/api/admin/orders', requireAuth, async (req, res) => {
  try {
    if (req.user.role !== 'Admin') return res.status(403).json({ error: 'Admin access required' });
    
    const orders = await dbHelpers.getAllOrders();
    res.json(orders);
  } catch (error) {
    console.error('Get all orders error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.put('/api/admin/orders/:id/status', requireAuth, async (req, res) => {
  try {
    if (req.user.role !== 'Admin') return res.status(403).json({ error: 'Admin access required' });
    
    const { status, tracking_number } = req.body;
    const validStatuses = ['pending_payment', 'paid', 'shipped', 'delivered', 'completed', 'cancelled'];
    
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ error: 'Invalid status' });
    }
    
    const order = await dbHelpers.getOrderById(req.params.id);
    if (!order) return res.status(404).json({ error: 'Order not found' });
    
    await dbHelpers.updateOrderStatus(req.params.id, status, { tracking_number });
    
    // Create notification for customer
    const notification = {
      id: nanoid(),
      user_id: order.user_id,
      type: 'approval', // Using approval type for order updates
      content_type: 'order',
      content_id: order.id,
      title: `Order ${status.replace('_', ' ').toUpperCase()}`,
      message: `Your order ${order.order_number} status has been updated to: ${status.replace('_', ' ').toUpperCase()}${tracking_number ? ` (Tracking: ${tracking_number})` : ''}.`
    };
    
    await dbHelpers.createNotification(notification);
    
    const updatedOrder = await dbHelpers.getOrderById(req.params.id);
    res.json(updatedOrder);
  } catch (error) {
    console.error('Update order status error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

const PORT = process.env.PORT || 3000;

// Initialize database and start server
async function startServer() {
  try {
    await initDatabase();
    app.listen(PORT, () => console.log(`Server running http://localhost:${PORT}`));
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

startServer();