import express from 'express';
import { createServer as createViteServer } from 'vite';
import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';

import fs from 'fs';
import dotenv from 'dotenv';

dotenv.config();

console.log(`Node version: ${process.version}`);
console.log(`Environment: ${process.env.NODE_ENV}`);

// Error handling for unexpected crashes
process.on('uncaughtException', (err) => {
  console.error('UNCAUGHT EXCEPTION! 💥 Shutting down...');
  console.error(err);
  process.exit(1);
});

process.on('unhandledRejection', (err: any) => {
  console.error('UNHANDLED REJECTION! 💥 Shutting down...');
  console.error(err);
  process.exit(1);
});

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Ensure database directory exists for production volumes
let DB_PATH = process.env.DB_PATH || (process.env.NODE_ENV === 'production' ? '/data/gas_station.db' : 'gas_station.db');
const dbDir = path.dirname(DB_PATH);

if (!fs.existsSync(dbDir)) {
  try {
    console.log(`Creating database directory: ${dbDir}`);
    fs.mkdirSync(dbDir, { recursive: true });
  } catch (e) {
    console.warn(`Could not create ${dbDir} directory. Falling back to local directory for database.`);
    DB_PATH = 'gas_station.db';
  }
}

console.log(`Using database at: ${DB_PATH}`);
let db: Database.Database;
try {
  db = new Database(DB_PATH);
  db.pragma('journal_mode = WAL'); // Better performance for SQLite
} catch (err) {
  console.error(`Failed to open database at ${DB_PATH}:`, err);
  console.log('Attempting to open database in current directory as fallback...');
  db = new Database('gas_station.db');
}

const ENV_JWT_SECRET = process.env.JWT_SECRET;
const IS_PROD = process.env.NODE_ENV === 'production';

// Debug check for the secret
if (ENV_JWT_SECRET) {
  console.log(`JWT_SECRET found (length: ${ENV_JWT_SECRET.length})`);
} else {
  console.log('JWT_SECRET is MISSING in environment variables');
}

if (IS_PROD && (!ENV_JWT_SECRET || ENV_JWT_SECRET.trim() === '')) {
  console.error('❌ FATAL ERROR: JWT_SECRET environment variable is missing or empty in production!');
  console.error('To fix this on Railway:');
  console.error('1. Go to your Railway Project -> Service (Ikez GAS Station)');
  console.error('2. Click on the "Variables" tab');
  console.error('3. Add JWT_SECRET = some_random_long_string');
  console.error('4. Make sure there are no spaces around the name or value');
  console.error('5. Click "Redeploy" if it doesnt happen automatically');
  throw new Error('CRITICAL: JWT_SECRET needed for operation. Set it in Railway Variables.');
}

if (!ENV_JWT_SECRET) {
  console.warn('⚠️ WARNING: JWT_SECRET is not set. Using insecure default for development.');
}

const JWT_SECRET = ENV_JWT_SECRET || 'insecure-dev-key';

async function startServer() {
  const app = express();
  
  // Trust proxy is required for express-rate-limit to work correctly behind the platform's proxy
  app.set('trust proxy', 1);
  
  // Security Headers
  app.use(helmet({
    contentSecurityPolicy: false, // Disable CSP for Vite dev server compatibility
  }));
  
  // Rate Limiting
  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100, // Limit each IP to 100 requests per windowMs
    message: { error: 'Too many requests, please try again later.' },
    standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
    legacyHeaders: false, // Disable the `X-RateLimit-*` headers
    validate: { trustProxy: false }, // Suppress proxy validation warnings as we've set trust proxy
  });
  app.use('/api/', limiter);

  app.use(express.json({ limit: '10kb' }));

  console.log('Initializing database...');
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT UNIQUE,
        password TEXT,
        role TEXT CHECK(role IN ('admin', 'seller', 'customer', 'super_admin'))
      );

      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT
      );

      CREATE TABLE IF NOT EXISTS inventory (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        current_stock REAL DEFAULT 0,
        min_threshold REAL DEFAULT 100
      );

      CREATE TABLE IF NOT EXISTS sales (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        customer_name TEXT,
        quantity_kg REAL,
        price_per_kg REAL,
        total_amount REAL,
        timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(user_id) REFERENCES users(id)
      );

      CREATE TABLE IF NOT EXISTS supply (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        quantity_kg REAL,
        timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS inventory_ledger (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        type TEXT CHECK(type IN ('sale', 'supply', 'adjustment')),
        quantity REAL,
        previous_stock REAL,
        new_stock REAL,
        timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(user_id) REFERENCES users(id)
      );

      INSERT OR IGNORE INTO users (email, password, role) VALUES ('admin@gas.com', 'admin123', 'admin');
      INSERT OR IGNORE INTO users (email, password, role) VALUES ('seller@gas.com', 'seller123', 'seller');
      INSERT OR IGNORE INTO users (email, password, role) VALUES ('super@gas.com', 'super123', 'super_admin');
      INSERT OR IGNORE INTO settings (key, value) VALUES ('price_per_kg', '1200');
      INSERT OR IGNORE INTO settings (key, value) VALUES ('system_paused', 'false');
      INSERT OR IGNORE INTO inventory (id, current_stock, min_threshold) VALUES (1, 500, 100);
    `);

    // Schema Migration: Add password column if it doesn't exist
    const usersCols = db.prepare("PRAGMA table_info(users)").all() as any[];
    if (!usersCols.find(c => c.name === 'password')) {
      console.log('Migrating database: Adding password column to users table');
      db.exec('ALTER TABLE users ADD COLUMN password TEXT');
      db.prepare('UPDATE users SET password = ? WHERE role = ?').run('admin123', 'admin');
      db.prepare('UPDATE users SET password = ? WHERE role = ?').run('seller123', 'seller');
    }

    // Schema Migration: Add customer_name column if it doesn't exist
    const salesCols = db.prepare("PRAGMA table_info(sales)").all() as any[];
    if (!salesCols.find(c => c.name === 'customer_name')) {
      console.log('Migrating database: Adding customer_name column to sales table');
      db.exec('ALTER TABLE sales ADD COLUMN customer_name TEXT');
    }

    // Schema Migration: Add customer_name to inventory_ledger
    const ledgerCols = db.prepare("PRAGMA table_info(inventory_ledger)").all() as any[];
    if (!ledgerCols.find(c => c.name === 'customer_name')) {
      console.log('Migrating database: Adding customer_name column to inventory_ledger table');
      db.exec('ALTER TABLE inventory_ledger ADD COLUMN customer_name TEXT');
    }
    // Schema Migration: Update users table constraint to include super_admin
    const tableSchema = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='users'").get() as { sql: string };
    if (tableSchema && !tableSchema.sql.includes('super_admin')) {
      console.log('Migrating database: Updating users table constraints');
      db.transaction(() => {
        db.exec('ALTER TABLE users RENAME TO users_old');
        db.exec(`
          CREATE TABLE users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            email TEXT UNIQUE,
            password TEXT,
            role TEXT CHECK(role IN ('admin', 'seller', 'customer', 'super_admin'))
          )
        `);
        db.exec('INSERT INTO users (id, email, password, role) SELECT id, email, password, role FROM users_old');
        db.exec('DROP TABLE users_old');
      })();
    }

    // Ensure super admin exists after migration
    db.prepare('INSERT OR IGNORE INTO users (email, password, role) VALUES (?, ?, ?)').run('super@gas.com', 'super123', 'super_admin');

    // Ensure default users have hashed passwords
    const users = db.prepare('SELECT * FROM users').all() as any[];
    console.log(`Checking ${users.length} users for password hashing...`);
    for (const user of users) {
      if (user.password && !user.password.startsWith('$2a$') && !user.password.startsWith('$2b$')) {
        console.log(`Hashing password for user: ${user.email}`);
        const hashedPassword = await bcrypt.hash(user.password, 10);
        db.prepare('UPDATE users SET password = ? WHERE id = ?').run(hashedPassword, user.id);
      }
    }

    console.log('Database initialized successfully.');
  } catch (err) {
    console.error('Database initialization failed:', err);
  }

  // Authentication Middleware
  const authenticateToken = (req: any, res: any, next: any) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) return res.status(401).json({ error: 'Access denied' });

    jwt.verify(token, JWT_SECRET, (err: any, user: any) => {
      if (err) return res.status(403).json({ error: 'Invalid token' });
      req.user = user;
      next();
    });
  };

  const authorizeRole = (roles: string[]) => {
    return (req: any, res: any, next: any) => {
      if (!roles.includes(req.user.role)) {
        return res.status(403).json({ error: 'Unauthorized' });
      }
      next();
    };
  };

  // API Routes
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  app.get('/api/config', (req, res) => {
    const price = db.prepare('SELECT value FROM settings WHERE key = ?').get('price_per_kg') as { value: string };
    const inventory = db.prepare('SELECT current_stock, min_threshold FROM inventory WHERE id = 1').get() as { current_stock: number, min_threshold: number };
    const paused = db.prepare('SELECT value FROM settings WHERE key = ?').get('system_paused') as { value: string };
    res.json({ 
      pricePerKg: parseFloat(price.value),
      currentStock: inventory.current_stock,
      minThreshold: inventory.min_threshold,
      isPaused: paused?.value === 'true'
    });
  });

  app.post('/api/login', async (req, res) => {
    try {
      const { email, password } = req.body;
      if (!email || !password) {
        console.log('Login failed: Missing email or password');
        return res.status(400).json({ error: 'Email and password required' });
      }

      console.log(`Login attempt for: ${email}`);
      const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email) as any;
      
      if (!user) {
        console.log(`Login failed: User not found for email ${email}`);
        return res.status(401).json({ error: 'Invalid email or password' });
      }

      const isPasswordMatch = await bcrypt.compare(password, user.password);
      console.log(`Password match for ${email}: ${isPasswordMatch}`);

      if (isPasswordMatch) {
        const token = jwt.sign(
          { id: user.id, email: user.email, role: user.role },
          JWT_SECRET,
          { expiresIn: '8h' }
        );
        const { password: _, ...userWithoutPassword } = user;
        console.log(`Login successful for: ${email}`);
        res.json({ user: userWithoutPassword, token });
      } else {
        res.status(401).json({ error: 'Invalid email or password' });
      }
    } catch (error: any) {
      console.error('Login error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  app.post('/api/sales', authenticateToken, authorizeRole(['admin', 'seller', 'super_admin']), (req: any, res: any) => {
    const paused = db.prepare('SELECT value FROM settings WHERE key = ?').get('system_paused') as { value: string };
    if (paused && paused.value === 'true') {
      return res.status(403).json({ error: 'System is currently paused. No transactions allowed.' });
    }

    const { quantityKg, customerName } = req.body;
    const userId = req.user.id;

    if (typeof quantityKg !== 'number' || quantityKg <= 0) {
      return res.status(400).json({ error: 'Invalid quantity. Must be a positive number.' });
    }
    
    const transaction = db.transaction(() => {
      const priceRow = db.prepare('SELECT value FROM settings WHERE key = ?').get('price_per_kg') as { value: string };
      const pricePerKg = parseFloat(priceRow.value);
      const totalAmount = quantityKg * pricePerKg;
      
      const inv = db.prepare('SELECT current_stock FROM inventory WHERE id = 1').get() as { current_stock: number };
      const newStock = inv.current_stock - quantityKg;
      
      if (newStock < 0) throw new Error('Insufficient stock');

      db.prepare('INSERT INTO sales (user_id, customer_name, quantity_kg, price_per_kg, total_amount) VALUES (?, ?, ?, ?, ?)').run(userId, customerName || 'Walk-in', quantityKg, pricePerKg, totalAmount);
      db.prepare('UPDATE inventory SET current_stock = ? WHERE id = 1').run(newStock);
      db.prepare('INSERT INTO inventory_ledger (user_id, type, quantity, previous_stock, new_stock, customer_name) VALUES (?, ?, ?, ?, ?, ?)').run(userId, 'sale', -quantityKg, inv.current_stock, newStock, customerName || 'Walk-in');
      
      return { totalAmount, newStock };
    });

    try {
      const result = transaction();
      res.json(result);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  });

  app.post('/api/admin/price', authenticateToken, authorizeRole(['admin', 'super_admin']), (req, res) => {
    const { price } = req.body;
    if (typeof price !== 'number' || price <= 0) {
      return res.status(400).json({ error: 'Invalid price. Must be a positive number.' });
    }
    db.prepare('UPDATE settings SET value = ? WHERE key = ?').run(price.toString(), 'price_per_kg');
    res.json({ success: true });
  });

  app.post('/api/admin/threshold', authenticateToken, authorizeRole(['admin', 'super_admin']), (req, res) => {
    const { threshold } = req.body;
    if (typeof threshold !== 'number' || threshold < 0) {
      return res.status(400).json({ error: 'Invalid threshold. Must be a non-negative number.' });
    }
    db.prepare('UPDATE inventory SET min_threshold = ? WHERE id = 1').run(threshold);
    res.json({ success: true });
  });

  app.post('/api/admin/supply', authenticateToken, authorizeRole(['admin', 'super_admin']), (req: any, res: any) => {
    const { quantityKg } = req.body;
    const userId = req.user.id;

    if (typeof quantityKg !== 'number' || quantityKg <= 0) {
      return res.status(400).json({ error: 'Invalid quantity. Must be a positive number.' });
    }

    const transaction = db.transaction(() => {
      const inv = db.prepare('SELECT current_stock FROM inventory WHERE id = 1').get() as { current_stock: number };
      const newStock = inv.current_stock + quantityKg;
      
      db.prepare('INSERT INTO supply (quantity_kg) VALUES (?)').run(quantityKg);
      db.prepare('UPDATE inventory SET current_stock = ? WHERE id = 1').run(newStock);
      db.prepare('INSERT INTO inventory_ledger (user_id, type, quantity, previous_stock, new_stock) VALUES (?, ?, ?, ?, ?)').run(userId, 'supply', quantityKg, inv.current_stock, newStock);
      
      return { newStock };
    });
    res.json(transaction());
  });

  app.post('/api/admin/adjust', authenticateToken, authorizeRole(['admin', 'super_admin']), (req: any, res: any) => {
    const { newQuantity } = req.body;
    const userId = req.user.id;

    if (typeof newQuantity !== 'number' || newQuantity < 0) {
      return res.status(400).json({ error: 'Invalid quantity. Must be a non-negative number.' });
    }

    const transaction = db.transaction(() => {
      const inv = db.prepare('SELECT current_stock FROM inventory WHERE id = 1').get() as { current_stock: number };
      const diff = newQuantity - inv.current_stock;
      
      db.prepare('UPDATE inventory SET current_stock = ? WHERE id = 1').run(newQuantity);
      db.prepare('INSERT INTO inventory_ledger (user_id, type, quantity, previous_stock, new_stock) VALUES (?, ?, ?, ?, ?)').run(userId, 'adjustment', diff, inv.current_stock, newQuantity);
      
      return { newStock: newQuantity };
    });
    res.json(transaction());
  });

  app.get('/api/admin/analytics', authenticateToken, authorizeRole(['admin', 'seller', 'super_admin']), (req, res) => {
    try {
      const totalSales = db.prepare('SELECT SUM(total_amount) as total FROM sales').get() as { total: number };
      const totalKgSold = db.prepare('SELECT SUM(quantity_kg) as total FROM sales').get() as { total: number };
      const recentSales = db.prepare(`
        SELECT s.*, u.email as seller_email 
        FROM sales s 
        LEFT JOIN users u ON s.user_id = u.id 
        ORDER BY s.timestamp DESC LIMIT 10
      `).all();
      const ledger = db.prepare(`
        SELECT l.*, u.email as user_email 
        FROM inventory_ledger l 
        LEFT JOIN users u ON l.user_id = u.id 
        ORDER BY l.timestamp DESC LIMIT 20
      `).all();

      res.json({
        totalRevenue: totalSales.total || 0,
        totalKgSold: totalKgSold.total || 0,
        recentSales,
        ledger
      });
    } catch (error: any) {
      console.error('Analytics error:', error);
      res.status(500).json({ error: 'Failed to fetch analytics' });
    }
  });

  // Delete Sale (Admin/Super Admin only)
  app.delete('/api/sales/:id', authenticateToken, (req: any, res: any) => {
    if (req.user.role !== 'admin' && req.user.role !== 'super_admin') {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    const { id } = req.params;

    try {
      const sale = db.prepare('SELECT * FROM sales WHERE id = ?').get(id) as any;
      if (!sale) return res.status(404).json({ error: 'Sale not found' });

      db.transaction(() => {
        // 1. Get current stock
        const inventory = db.prepare('SELECT current_stock FROM inventory WHERE id = 1').get() as any;
        const previousStock = inventory.current_stock;
        const newStock = previousStock + sale.quantity_kg;

        // 2. Update inventory
        db.prepare('UPDATE inventory SET current_stock = ? WHERE id = 1').run(newStock);

        // 3. Log the adjustment in ledger
        db.prepare(`
          INSERT INTO inventory_ledger (user_id, type, quantity, previous_stock, new_stock, customer_name)
          VALUES (?, 'adjustment', ?, ?, ?, ?)
        `).run(req.user.id, sale.quantity_kg, previousStock, newStock, `REVERT SALE #${id}`);

        // 4. Delete the sale
        db.prepare('DELETE FROM sales WHERE id = ?').run(id);
      })();

      res.json({ message: 'Sale deleted and inventory restored' });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Failed to delete sale' });
    }
  });

  // Super Admin Database Management Routes
  app.get('/api/super/tables/:table', authenticateToken, authorizeRole(['super_admin']), (req, res) => {
    const { table } = req.params;
    const allowedTables = ['users', 'settings', 'inventory', 'sales', 'supply', 'inventory_ledger'];
    if (!allowedTables.includes(table)) return res.status(400).json({ error: 'Invalid table' });
    
    try {
      const data = db.prepare(`SELECT * FROM ${table}`).all();
      res.json(data);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.post('/api/super/tables/:table', authenticateToken, authorizeRole(['super_admin']), async (req, res) => {
    const { table } = req.params;
    const allowedTables = ['users', 'settings', 'inventory', 'sales', 'supply', 'inventory_ledger'];
    if (!allowedTables.includes(table)) return res.status(400).json({ error: 'Invalid table' });

    const data = { ...req.body };
    
    // Hash password if inserting into users table
    if (table === 'users' && data.password) {
      data.password = await bcrypt.hash(data.password, 10);
    }

    const columns = Object.keys(data).join(', ');
    const placeholders = Object.keys(data).map(() => '?').join(', ');
    const values = Object.values(data);

    try {
      db.prepare(`INSERT INTO ${table} (${columns}) VALUES (${placeholders})`).run(...values);
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.put('/api/super/tables/:table/:id', authenticateToken, authorizeRole(['super_admin']), async (req, res) => {
    const { table, id } = req.params;
    const allowedTables = ['users', 'settings', 'inventory', 'sales', 'supply', 'inventory_ledger'];
    if (!allowedTables.includes(table)) return res.status(400).json({ error: 'Invalid table' });

    const data = { ...req.body };

    // Protection for super_admin role
    if (table === 'users') {
      const userToUpdate = db.prepare('SELECT role FROM users WHERE id = ?').get(id) as any;
      if (userToUpdate && userToUpdate.role === 'super_admin' && data.role && data.role !== 'super_admin') {
        const superAdminCount = db.prepare('SELECT COUNT(*) as count FROM users WHERE role = ?').get('super_admin') as { count: number };
        if (superAdminCount.count <= 1) {
          return res.status(400).json({ error: 'Cannot change the role of the last Super Admin.' });
        }
      }
    }

    // Hash password if updating users table and password is provided
    if (table === 'users' && data.password && !data.password.startsWith('$2a$')) {
      data.password = await bcrypt.hash(data.password, 10);
    }

    const updates = Object.keys(data).map(key => `${key} = ?`).join(', ');
    const values = [...Object.values(data), id];

    try {
      const pk = table === 'settings' ? 'key' : 'id';
      db.prepare(`UPDATE ${table} SET ${updates} WHERE ${pk} = ?`).run(...values);
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.delete('/api/super/tables/:table/:id', authenticateToken, authorizeRole(['super_admin']), (req, res) => {
    const { table, id } = req.params;
    const allowedTables = ['users', 'settings', 'inventory', 'sales', 'supply', 'inventory_ledger'];
    if (!allowedTables.includes(table)) return res.status(400).json({ error: 'Invalid table' });

    // Protection for super_admin deletion
    if (table === 'users') {
      const userToDelete = db.prepare('SELECT role FROM users WHERE id = ?').get(id) as any;
      if (userToDelete && userToDelete.role === 'super_admin') {
        return res.status(400).json({ error: 'Super Admin accounts cannot be deleted. Downgrade their role first if necessary.' });
      }
    }

    try {
      const pk = table === 'settings' ? 'key' : 'id';
      
      if (table === 'users') {
        // Handle foreign key constraints manually by setting user_id to NULL in related tables
        db.transaction(() => {
          db.prepare('UPDATE sales SET user_id = NULL WHERE user_id = ?').run(id);
          db.prepare('UPDATE inventory_ledger SET user_id = NULL WHERE user_id = ?').run(id);
          db.prepare(`DELETE FROM ${table} WHERE ${pk} = ?`).run(id);
        })();
      } else {
        db.prepare(`DELETE FROM ${table} WHERE ${pk} = ?`).run(id);
      }
      
      res.json({ success: true });
    } catch (error: any) {
      console.error(`Error deleting from ${table}:`, error);
      res.status(500).json({ error: error.message });
    }
  });

  app.post('/api/super/pause', authenticateToken, authorizeRole(['super_admin']), (req, res) => {
    const { paused } = req.body;
    db.prepare('UPDATE settings SET value = ? WHERE key = ?').run(paused ? 'true' : 'false', 'system_paused');
    res.json({ success: true, paused });
  });

  app.post('/api/super/reset', authenticateToken, authorizeRole(['super_admin']), (req, res) => {
    try {
      db.transaction(() => {
        db.exec('DELETE FROM sales');
        db.exec('DELETE FROM supply');
        db.exec('DELETE FROM inventory_ledger');
        db.exec('UPDATE inventory SET current_stock = 0 WHERE id = 1');
        // Delete all users except super_admins
        db.exec("DELETE FROM users WHERE role != 'super_admin'");
      })();
      res.json({ success: true });
    } catch (error: any) {
      console.error('Reset error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  app.get('/api/super/revenue/monthly', authenticateToken, authorizeRole(['super_admin', 'admin']), (req, res) => {
    try {
      const monthlyRevenue = db.prepare(`
        SELECT 
          strftime('%Y-%m', timestamp) as month,
          SUM(total_amount) as revenue,
          SUM(quantity_kg) as total_kg,
          COUNT(*) as transaction_count
        FROM sales
        GROUP BY month
        ORDER BY month DESC
      `).all();
      res.json(monthlyRevenue);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.get('/api/super/revenue/month/:month', authenticateToken, authorizeRole(['super_admin', 'admin']), (req, res) => {
    const { month } = req.params; // Format: YYYY-MM
    try {
      const details = db.prepare(`
        SELECT s.*, u.email as seller_email
        FROM sales s
        JOIN users u ON s.user_id = u.id
        WHERE strftime('%Y-%m', s.timestamp) = ?
        ORDER BY s.timestamp DESC
      `).all(month);
      res.json(details);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static('dist'));
    app.get('*', (req, res) => {
      res.sendFile(path.join(__dirname, 'dist', 'index.html'));
    });
  }

  const PORT = process.env.PORT || 3000;
  app.listen(Number(PORT), '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
