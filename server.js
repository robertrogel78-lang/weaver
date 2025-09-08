const express = require('express');
const cors = require('cors');
const { nanoid } = require('nanoid');
const bcrypt = require('bcryptjs');
const { initDatabase, dbHelpers } = require('./database');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// Auth
app.post('/api/register', async (req, res) => {
  try {
    const { name, email, password, role } = req.body;
    if (!name || !email || !password || !role) return res.status(400).json({ error: 'Missing fields' });
    if (!['Customer', 'Weaver', 'NGO'].includes(role)) return res.status(400).json({ error: 'Invalid role' });
    
    const existingUser = await dbHelpers.findUserByEmail(email);
    if (existingUser) return res.status(409).json({ error: 'Email already registered' });
    
    const user = { 
      id: nanoid(), 
      role, 
      name, 
      email, 
      password_hash: bcrypt.hashSync(password, 8) 
    };
    
    await dbHelpers.createUser(user);
    const token = nanoid();
    await dbHelpers.createSession(token, user.id);
    
    res.status(201).json({ 
      token, 
      user: { id: user.id, name: user.name, email: user.email, role: user.role } 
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
      stock: 10 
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
    
    const { title, content } = req.body;
    const story = { 
      id: nanoid(), 
      title, 
      content, 
      media: [], 
      author_id: req.user.id 
    };
    
    await dbHelpers.createStory(story);
    res.status(201).json(story);
  } catch (error) {
    console.error('Create story error:', error);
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