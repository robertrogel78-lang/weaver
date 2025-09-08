# Weave Platform

A digital platform for preserving indigenous weaving through e-commerce, community stories, and fundraising campaigns.

## Features

- **Multi-role user system**: Customers, Weavers, and NGOs
- **E-commerce functionality**: Product catalog, shopping cart, checkout
- **Community features**: Stories and fundraising campaigns
- **Persistent data storage**: SQLite database for user accounts, purchases, and donations
- **Role-based access control**: Different features for different user types

## Getting Started

1. Install dependencies:
   ```bash
   npm install
   ```

2. Start the server:
   ```bash
   npm start
   ```

3. Open your browser to `http://localhost:3000`

## User Roles

- **Customer**: Browse products, make purchases, donate to campaigns
- **Weaver**: Upload products, create stories, manage inventory
- **NGO**: Launch fundraising campaigns, create stories

## Database

The application uses SQLite for persistent storage. The database file (`weave_platform.db`) is automatically created on first run with all necessary tables and seed data.

## API Endpoints

- `POST /api/register` - User registration
- `POST /api/login` - User login
- `POST /api/logout` - User logout
- `GET /api/products` - List products
- `POST /api/products` - Create product (Weavers only)
- `GET /api/cart` - Get user's cart
- `POST /api/cart/add` - Add item to cart
- `POST /api/cart/checkout` - Process checkout
- `GET /api/stories` - List stories
- `POST /api/stories` - Create story (Weavers/NGOs only)
- `GET /api/campaigns` - List campaigns
- `POST /api/campaigns` - Create campaign (NGOs only)
- `POST /api/donate` - Make donation

## Technology Stack

- **Backend**: Node.js, Express.js, SQLite3
- **Frontend**: Vanilla JavaScript, Modern CSS
- **Authentication**: Session-based with bcrypt password hashing
- **Database**: SQLite with comprehensive schema for users, products, cart, stories, campaigns, and donations
