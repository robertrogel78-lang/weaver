const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.join(__dirname, 'weave_platform.db');
const db = new sqlite3.Database(dbPath);

// Initialize database tables
function initDatabase() {
  return new Promise((resolve, reject) => {
    db.serialize(() => {
      // Users table
      db.run(`CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        role TEXT NOT NULL CHECK(role IN ('Customer', 'Weaver', 'NGO', 'Admin')),
        name TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`);

      // Sessions table
      db.run(`CREATE TABLE IF NOT EXISTS sessions (
        token TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
      )`);

      // Products table
      db.run(`CREATE TABLE IF NOT EXISTS products (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT,
        price REAL NOT NULL,
        photos TEXT, -- JSON array of photo URLs
        stock INTEGER DEFAULT 0,
        badge TEXT,
        status TEXT DEFAULT 'pending' CHECK(status IN ('pending', 'approved', 'rejected')),
        validated_by TEXT,
        validated_at DATETIME,
        creator_id TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (validated_by) REFERENCES users (id) ON DELETE SET NULL,
        FOREIGN KEY (creator_id) REFERENCES users (id) ON DELETE CASCADE
      )`);

      // Cart items table
      db.run(`CREATE TABLE IF NOT EXISTS cart_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id TEXT NOT NULL,
        product_id TEXT NOT NULL,
        quantity INTEGER NOT NULL DEFAULT 1,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
        FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE,
        UNIQUE(user_id, product_id)
      )`);

      // Stories table
      db.run(`CREATE TABLE IF NOT EXISTS stories (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        content TEXT,
        media TEXT, -- JSON array of media URLs
        author_id TEXT NOT NULL,
        status TEXT DEFAULT 'pending' CHECK(status IN ('pending', 'approved', 'rejected')),
        validated_by TEXT,
        validated_at DATETIME,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (author_id) REFERENCES users (id) ON DELETE CASCADE,
        FOREIGN KEY (validated_by) REFERENCES users (id) ON DELETE SET NULL
      )`);

      // Campaigns table
      db.run(`CREATE TABLE IF NOT EXISTS campaigns (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        description TEXT,
        target_amount REAL NOT NULL,
        raised_amount REAL DEFAULT 0,
        photos TEXT, -- JSON array of photo URLs
        creator_id TEXT NOT NULL,
        status TEXT DEFAULT 'pending' CHECK(status IN ('pending', 'approved', 'rejected')),
        validated_by TEXT,
        validated_at DATETIME,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (creator_id) REFERENCES users (id) ON DELETE CASCADE,
        FOREIGN KEY (validated_by) REFERENCES users (id) ON DELETE SET NULL
      )`);

      // Donations table
      db.run(`CREATE TABLE IF NOT EXISTS donations (
        id TEXT PRIMARY KEY,
        amount REAL NOT NULL,
        donor_id TEXT NOT NULL,
        campaign_id TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (donor_id) REFERENCES users (id) ON DELETE CASCADE,
        FOREIGN KEY (campaign_id) REFERENCES campaigns (id) ON DELETE CASCADE
      )`);

      // Seed initial data
      seedInitialData(() => {
        console.log('Database initialized successfully');
        resolve();
      });
    });
  });
}

function seedInitialData(callback) {
  // Check if products already exist
  db.get("SELECT COUNT(*) as count FROM products", (err, row) => {
    if (err) {
      console.error('Error checking products:', err);
      callback();
      return;
    }

    if (row.count > 0) {
      // Data already seeded, but let's clear campaigns to ensure we have the right number
      db.run("DELETE FROM campaigns", (err) => {
        if (err) {
          console.error('Error clearing campaigns:', err);
        }
        // Continue with seeding campaigns
        seedCampaigns();
        callback();
      });
      return;
    }

    // Seed products - CORDILLERA WEAVING CULTURE (10 products)
    const products = [
      { id: 'p1', name: 'Ifugao Woven Fabric (Red with stripes)', description: 'Handwoven Ifugao textile with bold red and black stripes. Perfect for clothing, crafts, and cultural wear.', price: 950, photos: JSON.stringify(['http://localhost:3000/images/products/product1.jpg']), stock: 12, badge: 'NEW' },
      { id: 'p2', name: 'Ikat Weave (Black with colorful designs)', description: 'Traditional Ikat handwoven fabric featuring intricate geometric patterns. A vibrant piece for garments or home décor.', price: 950, photos: JSON.stringify(['http://localhost:3000/images/products/product2.jpg']), stock: 18, badge: 'NEW' },
      { id: 'p3', name: 'Cordillera Woven Cloth (Shoulder wear)', description: 'Authentic Cordillera woven fabric, lightweight and versatile. Can be worn as a sash, scarf, or accent cloth.', price: 1950, photos: JSON.stringify(['http://localhost:3000/images/products/product3.jpg']), stock: 9, badge: 'HOT' },
      { id: 'p4', name: 'Handwoven Textile (Woman weaving)', description: 'Authentic handwoven fabric made on a traditional backstrap loom. A cultural masterpiece for collectors and designers.', price: 2450, photos: JSON.stringify(['http://localhost:3000/images/products/product4.jpg']), stock: 10 },
      { id: 'p5', name: 'Ifugao Woven Scarf (Red with fringes)', description: 'Elegant handwoven scarf from Ifugao. Perfect as an accessory or souvenir with rich cultural heritage.', price: 700, photos: JSON.stringify(['http://localhost:3000/images/products/product5.jpg']), stock: 30, badge: 'TREND' },
      { id: 'p6', name: 'Philippine Handwoven Fabrics (Mixed colors)', description: 'A collection of authentic Philippine weaves: Inabel, Ikat, Hablon, and more. Ideal for fashion and home projects.', price: 1450, photos: JSON.stringify(['http://localhost:3000/images/products/product6.jpg']), stock: 7 },
      { id: 'p7', name: 'Modern Fashion Denim Outfit', description: 'Trendy denim jacket and bralette set. Casual, chic, and easy to style for everyday wear.', price: 600, photos: JSON.stringify(['http://localhost:3000/images/products/product7.jpg']), stock: 25 },
      { id: 'p8', name: 'Inabel Blouse (Brown with diamond designs)', description: 'Stylish blouse made from Inabel fabric, blending tradition with modern fashion. Comfortable and unique.', price: 450, photos: JSON.stringify(['http://localhost:3000/images/products/product8.jpg']), stock: 40 },
      { id: 'p9', name: 'Cordillera Woven Earrings', description: 'Handmade earrings crafted from Cordillera fabric and beads. Adds a cultural touch to any outfit.', price: 1200, photos: JSON.stringify(['http://localhost:3000/images/products/product9.jpg']), stock: 16 },
      { id: 'p10', name: 'Cordillera Woven Face Mask', description: 'Reusable face mask made with handwoven Cordillera fabric. Stylish, eco-friendly, and breathable', price: 800, photos: JSON.stringify(['http://localhost:3000/images/products/product10.jpg']), stock: 22 }
    ];

    const stmt = db.prepare("INSERT INTO products (id, name, description, price, photos, stock, badge, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
    products.forEach(product => {
      stmt.run(product.id, product.name, product.description, product.price, product.photos, product.stock, product.badge, 'approved');
    });
    stmt.finalize();

    // Seed initial stories - CORDILLERA WEAVING CULTURE (3 stories)
    db.run("INSERT INTO stories (id, title, content, media, author_id, status) VALUES (?, ?, ?, ?, ?, ?)", 
      ['s1', 'Masks that Reveal History – Cordillera Weaves in the Time of Pandemic',
      "When the COVID-19 pandemic struck, Cordilleran weavers faced sudden loss of markets. ...",
      JSON.stringify(['http://localhost:3000/images/stories/image1.jpg']), 'system', 'approved']);
    
    db.run("INSERT INTO stories (id, title, content, media, author_id, status) VALUES (?, ?, ?, ?, ?, ?)", 
      ['s2', 'The Threads of Culture – DOT Cordillera Bazaar Exhibit',
      "In every thread of a Cordilleran weave lies a story. ...",
      JSON.stringify(['http://localhost:3000/images/stories/image2.jpg']), 'system', 'approved']);
    
    db.run("INSERT INTO stories (id, title, content, media, author_id, status) VALUES (?, ?, ?, ?, ?, ?)", 
      ['s3', 'Handwoven Tales – The Warp and Weft of Cordillera Textiles',
      "At the Museo Kordilyera in Baguio City, the exhibit ...",
      JSON.stringify(['http://localhost:3000/images/stories/image3.jpg']), 'system', 'approved']);

    // Seed campaigns
    seedCampaigns();
    callback();
  });
}

function seedCampaigns() {
  // Seed initial campaigns - CORDILLERA WEAVING CULTURE (2 campaigns)
  db.run("INSERT INTO campaigns (id, title, description, target_amount, raised_amount, photos, creator_id, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", 
    ['c1', 'DOT opens bazaar, exhibit of Cordillera weave', 'A Department of Tourism initiative showcasing Cordilleran handwoven textiles.', 25000, 6000, JSON.stringify(['http://localhost:3000/images/campaigns/image1.jpg']), 'system', 'approved']);
  
  db.run("INSERT INTO campaigns (id, title, description, target_amount, raised_amount, photos, creator_id, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", 
    ['c2', 'Masks Reveal History of Cordillera Fabrics', 'A cultural innovation during the COVID-19 pandemic.', 40000, 12500, JSON.stringify(['http://localhost:3000/images/campaigns/image3.jpg']), 'system', 'approved']);
}

// Database helper functions
const dbHelpers = {
  // User operations
  createUser: (user) => {
    return new Promise((resolve, reject) => {
      db.run("INSERT INTO users (id, role, name, email, password_hash) VALUES (?, ?, ?, ?, ?)",
        [user.id, user.role, user.name, user.email, user.password_hash], function(err) {
          if (err) reject(err);
          else resolve({ id: this.lastID, ...user });
        });
    });
  },

  findUserByEmail: (email) => {
    return new Promise((resolve, reject) => {
      db.get("SELECT * FROM users WHERE email = ?", [email], (err, row) => {
        if (err) reject(err);
        else resolve(row);
      });
    });
  },

  findUserById: (id) => {
    return new Promise((resolve, reject) => {
      db.get("SELECT * FROM users WHERE id = ?", [id], (err, row) => {
        if (err) reject(err);
        else resolve(row);
      });
    });
  },

  // Session operations
  createSession: (token, userId) => {
    return new Promise((resolve, reject) => {
      db.run("INSERT INTO sessions (token, user_id) VALUES (?, ?)", [token, userId], function(err) {
        if (err) reject(err);
        else resolve();
      });
    });
  },

  findSession: (token) => {
    return new Promise((resolve, reject) => {
      db.get("SELECT * FROM sessions WHERE token = ?", [token], (err, row) => {
        if (err) reject(err);
        else resolve(row);
      });
    });
  },

  deleteSession: (token) => {
    return new Promise((resolve, reject) => {
      db.run("DELETE FROM sessions WHERE token = ?", [token], function(err) {
        if (err) reject(err);
        else resolve();
      });
    });
  },

  // Product operations
  getAllProducts: () => {
    return new Promise((resolve, reject) => {
      db.all("SELECT * FROM products WHERE status = 'approved' ORDER BY created_at DESC", (err, rows) => {
        if (err) reject(err);
        else {
          const products = rows.map(row => ({
            ...row,
            photos: JSON.parse(row.photos || '[]')
          }));
          resolve(products);
        }
      });
    });
  },

  getAllProductsForAdmin: () => {
    return new Promise((resolve, reject) => {
      db.all("SELECT * FROM products ORDER BY created_at DESC", (err, rows) => {
        if (err) reject(err);
        else {
          const products = rows.map(row => ({
            ...row,
            photos: JSON.parse(row.photos || '[]')
          }));
          resolve(products);
        }
      });
    });
  },

  createProduct: (product) => {
    return new Promise((resolve, reject) => {
      db.run("INSERT INTO products (id, name, description, price, photos, stock, creator_id) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [product.id, product.name, product.description, product.price, JSON.stringify(product.photos || []), product.stock || 10, product.creator_id], function(err) {
          if (err) reject(err);
          else resolve({ id: product.id, ...product });
        });
    });
  },

  updateProduct: (id, updates) => {
    return new Promise((resolve, reject) => {
      const fields = Object.keys(updates).map(key => `${key} = ?`).join(', ');
      const values = Object.values(updates);
      if (updates.photos) {
        values[values.indexOf(updates.photos)] = JSON.stringify(updates.photos);
      }
      values.push(id);
      
      db.run(`UPDATE products SET ${fields} WHERE id = ?`, values, function(err) {
        if (err) reject(err);
        else resolve();
      });
    });
  },

  // Cart operations
  getCart: (userId) => {
    return new Promise((resolve, reject) => {
      db.all("SELECT product_id, quantity FROM cart_items WHERE user_id = ?", [userId], (err, rows) => {
        if (err) reject(err);
        else resolve(rows.map(row => ({ productId: row.product_id, qty: row.quantity })));
      });
    });
  },

  addToCart: (userId, productId, quantity = 1) => {
    return new Promise((resolve, reject) => {
      db.run("INSERT OR REPLACE INTO cart_items (user_id, product_id, quantity) VALUES (?, ?, COALESCE((SELECT quantity FROM cart_items WHERE user_id = ? AND product_id = ?), 0) + ?)",
        [userId, productId, userId, productId, quantity], function(err) {
          if (err) reject(err);
          else resolve();
        });
    });
  },

  removeFromCart: (userId, productId) => {
    return new Promise((resolve, reject) => {
      db.run("DELETE FROM cart_items WHERE user_id = ? AND product_id = ?", [userId, productId], function(err) {
        if (err) reject(err);
        else resolve();
      });
    });
  },

  clearCart: (userId) => {
    return new Promise((resolve, reject) => {
      db.run("DELETE FROM cart_items WHERE user_id = ?", [userId], function(err) {
        if (err) reject(err);
        else resolve();
      });
    });
  },

  // Story operations
  getAllStories: () => {
    return new Promise((resolve, reject) => {
      db.all("SELECT * FROM stories WHERE status = 'approved' ORDER BY created_at DESC", (err, rows) => {
        if (err) reject(err);
        else {
          const stories = rows.map(row => ({
            ...row,
            media: JSON.parse(row.media || '[]')
          }));
          resolve(stories);
        }
      });
    });
  },

  getAllStoriesForAdmin: () => {
    return new Promise((resolve, reject) => {
      db.all("SELECT * FROM stories ORDER BY created_at DESC", (err, rows) => {
        if (err) reject(err);
        else {
          const stories = rows.map(row => ({
            ...row,
            media: JSON.parse(row.media || '[]')
          }));
          resolve(stories);
        }
      });
    });
  },

  createStory: (story) => {
    return new Promise((resolve, reject) => {
      db.run("INSERT INTO stories (id, title, content, media, author_id) VALUES (?, ?, ?, ?, ?)",
        [story.id, story.title, story.content, JSON.stringify(story.media || []), story.author_id], function(err) {
          if (err) reject(err);
          else resolve({ id: story.id, ...story });
        });
    });
  },

  // Campaign operations
  getAllCampaigns: () => {
    return new Promise((resolve, reject) => {
      db.all("SELECT * FROM campaigns WHERE status = 'approved' ORDER BY created_at DESC", (err, rows) => {
        if (err) reject(err);
        else {
          const campaigns = rows.map(row => ({
            ...row,
            photos: JSON.parse(row.photos || '[]')
          }));
          resolve(campaigns);
        }
      });
    });
  },

  getAllCampaignsForAdmin: () => {
    return new Promise((resolve, reject) => {
      db.all("SELECT * FROM campaigns ORDER BY created_at DESC", (err, rows) => {
        if (err) reject(err);
        else {
          const campaigns = rows.map(row => ({
            ...row,
            photos: JSON.parse(row.photos || '[]')
          }));
          resolve(campaigns);
        }
      });
    });
  },

  createCampaign: (campaign) => {
    return new Promise((resolve, reject) => {
      db.run("INSERT INTO campaigns (id, title, description, target_amount, creator_id) VALUES (?, ?, ?, ?, ?)",
        [campaign.id, campaign.title, campaign.description, campaign.target_amount, campaign.creator_id], function(err) {
          if (err) reject(err);
          else resolve({ id: campaign.id, ...campaign });
        });
    });
  },

  // Donation operations
  createDonation: (donation) => {
    return new Promise((resolve, reject) => {
      db.run("INSERT INTO donations (id, amount, donor_id, campaign_id) VALUES (?, ?, ?, ?)",
        [donation.id, donation.amount, donation.donor_id, donation.campaign_id], function(err) {
          if (err) reject(err);
          else resolve({ id: donation.id, ...donation });
        });
    });
  },

  updateCampaignRaised: (campaignId, amount) => {
    return new Promise((resolve, reject) => {
      db.run("UPDATE campaigns SET raised_amount = raised_amount + ? WHERE id = ?", [amount, campaignId], function(err) {
        if (err) reject(err);
        else resolve();
      });
    });
  },

  // Validation operations
  validateContent: (type, id, status, validatedBy) => {
    return new Promise((resolve, reject) => {
      const table = type === 'product' ? 'products' : type === 'story' ? 'stories' : 'campaigns';
      const idField = type === 'product' ? 'id' : type === 'story' ? 'id' : 'id';
      
      db.run(`UPDATE ${table} SET status = ?, validated_by = ?, validated_at = CURRENT_TIMESTAMP WHERE ${idField} = ?`, 
        [status, validatedBy, id], function(err) {
          if (err) reject(err);
          else resolve();
        });
    });
  },

  getPendingContent: () => {
    return new Promise((resolve, reject) => {
      const queries = [
        "SELECT 'product' as type, id, name as title, description, created_at, 'pending' as status FROM products WHERE status = 'pending'",
        "SELECT 'story' as type, id, title, content as description, created_at, status FROM stories WHERE status = 'pending'",
        "SELECT 'campaign' as type, id, title, description, created_at, status FROM campaigns WHERE status = 'pending'"
      ];
      
      Promise.all(queries.map(query => 
        new Promise((resolve, reject) => {
          db.all(query, (err, rows) => {
            if (err) reject(err);
            else resolve(rows);
          });
        })
      )).then(results => {
        const allPending = results.flat();
        resolve(allPending.sort((a, b) => new Date(b.created_at) - new Date(a.created_at)));
      }).catch(reject);
    });
  },

  // Delete operations
  deleteProduct: (id) => {
    return new Promise((resolve, reject) => {
      db.run("DELETE FROM products WHERE id = ?", [id], function(err) {
        if (err) reject(err);
        else resolve();
      });
    });
  },

  deleteStory: (id) => {
    return new Promise((resolve, reject) => {
      db.run("DELETE FROM stories WHERE id = ?", [id], function(err) {
        if (err) reject(err);
        else resolve();
      });
    });
  },

  deleteCampaign: (id) => {
    return new Promise((resolve, reject) => {
      db.run("DELETE FROM campaigns WHERE id = ?", [id], function(err) {
        if (err) reject(err);
        else resolve();
      });
    });
  },

  // Get content by ID for ownership verification
  getProductById: (id) => {
    return new Promise((resolve, reject) => {
      db.get("SELECT * FROM products WHERE id = ?", [id], (err, row) => {
        if (err) reject(err);
        else resolve(row);
      });
    });
  },

  getStoryById: (id) => {
    return new Promise((resolve, reject) => {
      db.get("SELECT * FROM stories WHERE id = ?", [id], (err, row) => {
        if (err) reject(err);
        else resolve(row);
      });
    });
  },

  getCampaignById: (id) => {
    return new Promise((resolve, reject) => {
      db.get("SELECT * FROM campaigns WHERE id = ?", [id], (err, row) => {
        if (err) reject(err);
        else resolve(row);
      });
    });
  }
};

module.exports = { db, initDatabase, dbHelpers };
