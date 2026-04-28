import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Fuel, 
  ShoppingCart, 
  Settings, 
  History, 
  TrendingUp, 
  AlertTriangle, 
  LogOut, 
  ChevronRight, 
  Plus, 
  Minus,
  Search,
  Database,
  User as UserIcon,
  Users,
  DollarSign,
  Package,
  CheckCircle,
  AlertCircle,
  Pause,
  RefreshCw
} from 'lucide-react';
import { User, AppConfig, AnalyticsData, UserRole } from './types';

// --- Components ---

const StatCard = ({ title, value, icon: Icon, color = 'blue', subValue }: any) => (
  <motion.div 
    initial={{ opacity: 0, y: 20 }}
    animate={{ opacity: 1, y: 0 }}
    className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 flex items-center gap-4"
  >
    <div className={`p-3 rounded-xl bg-${color}-50 text-${color}-600`}>
      <Icon size={24} />
    </div>
    <div>
      <p className="text-sm font-medium text-slate-500 uppercase tracking-wider">{title}</p>
      <h3 className="text-2xl font-bold text-slate-900">{value}</h3>
      {subValue && <p className="text-xs text-slate-400 mt-1">{subValue}</p>}
    </div>
  </motion.div>
);

export default function App() {
  const [user, setUser] = useState<User | null>(() => {
    const saved = localStorage.getItem('gas_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('gas_token'));
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [activeTab, setActiveTab] = useState<'sales' | 'admin' | 'supply' | 'history' | 'database' | 'staff' | 'revenue' | 'system'>('sales');
  const [accessCount, setAccessCount] = useState(0);
  const [isAuthPage, setIsAuthPage] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ text: string, type: 'success' | 'error' } | null>(null);
  const [saleQuantity, setSaleQuantity] = useState<string>('');
  const [historySearch, setHistorySearch] = useState('');
  const [historySearch, setHistorySearch] = useState('');

  const authFetch = useCallback(async (url: string, options: any = {}) => {
    if (!token) {
      handleLogout();
      setMessage({ text: 'Authentication required', type: 'error' });
      throw new Error('No token');
    }

    const headers = {
      ...options.headers,
      'Authorization': `Bearer ${token}`
    };
    
    try {
      const res = await fetch(url, { ...options, headers });
      if (res.status === 401 || res.status === 403) {
        handleLogout();
        setMessage({ text: 'Session expired. Please login again.', type: 'error' });
        throw new Error('Session expired');
      }
      return res;
    } catch (err: any) {
      if (err.message === 'Session expired') throw err;
      console.error(`Fetch error for ${url}:`, err);
      throw err;
    }
  }, [token]);

  const handleLogout = () => {
    setUser(null);
    setToken(null);
    setMessage(null);
    localStorage.removeItem('gas_user');
    localStorage.removeItem('gas_token');
    setActiveTab('sales');
  };

  const fetchConfig = useCallback(async () => {
    try {
      const res = await fetch('/api/config');
      const data = await res.json();
      setConfig(data);
    } catch (err) {
      console.error('Failed to fetch config', err);
    }
  }, []);

  const fetchAnalytics = useCallback(async () => {
    if (!user || !token) return;
    try {
      const res = await authFetch('/api/admin/analytics');
      const data = await res.json();
      setAnalytics(data);
    } catch (err: any) {
      if (err.message !== 'Session expired') {
        console.error('Failed to fetch analytics', err);
        setMessage({ text: 'Failed to fetch analytics data', type: 'error' });
      }
    }
  }, [user, token, authFetch]);

  useEffect(() => {
    fetchConfig();
  }, [fetchConfig]);

  useEffect(() => {
    if (user) {
      fetchAnalytics();
    }
  }, [user, fetchAnalytics]);

  const handleFooterClick = () => {
    const newCount = accessCount + 1;
    setAccessCount(newCount);
    if (newCount === 5) {
      setIsAuthPage(true);
      setAccessCount(0);
    }
  };

  const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setMessage(null);
    const formData = new FormData(e.currentTarget);
    const email = formData.get('email') as string;
    const password = formData.get('password') as string;
    console.log(`Attempting login for ${email}`);
    setLoading(true);
    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      console.log(`Login response status: ${res.status}`);
      if (res.ok) {
        const { user: userData, token: userToken } = await res.json();
        console.log('Login successful, user data received');
        setUser(userData);
        setToken(userToken);
        localStorage.setItem('gas_user', JSON.stringify(userData));
        localStorage.setItem('gas_token', userToken);
        setIsAuthPage(false);
        // Redirect logic as per Instruction I
        if (userData.role === 'admin' || userData.role === 'super_admin') setActiveTab('admin');
        else if (userData.role === 'seller') setActiveTab('sales');
      } else {
        const data = await res.json();
        console.log(`Login failed: ${data.error}`);
        setMessage({ text: data.error || 'Invalid credentials', type: 'error' });
      }
    } catch (err: any) {
      console.error('Login fetch error:', err);
      setMessage({ text: `Connection error: ${err.message || 'Server unreachable'}`, type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const handleSale = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setMessage(null);
    if (!user) return;
    const formData = new FormData(e.currentTarget);
    const quantityKg = parseFloat(formData.get('quantity') as string);
    const customerName = formData.get('customerName') as string;
    
    setLoading(true);
    try {
      const res = await authFetch('/api/sales', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quantityKg, customerName })
      });
      const data = await res.json();
      if (res.ok) {
        setMessage({ text: `Sale successful! Total: ₦${data.totalAmount.toLocaleString()}`, type: 'success' });
        setSaleQuantity('');
        fetchConfig();
        fetchAnalytics();
        (e.target as HTMLFormElement).reset();
      } else {
        setMessage({ text: data.error || 'Sale failed', type: 'error' });
      }
    } catch (err) {
      setMessage({ text: 'Connection error', type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const handleUpdatePrice = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setMessage(null);
    const formData = new FormData(e.currentTarget);
    const price = parseFloat(formData.get('price') as string);
    try {
      const res = await authFetch('/api/admin/price', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ price })
      });
      if (res.ok) {
        setMessage({ text: 'Price updated successfully', type: 'success' });
        fetchConfig();
      } else {
        const data = await res.json();
        setMessage({ text: data.error || 'Failed to update price', type: 'error' });
      }
    } catch (err) {
      setMessage({ text: 'Failed to update price', type: 'error' });
    }
  };

  const handleUpdateThreshold = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setMessage(null);
    const formData = new FormData(e.currentTarget);
    const threshold = parseFloat(formData.get('threshold') as string);
    try {
      const res = await authFetch('/api/admin/threshold', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ threshold })
      });
      if (res.ok) {
        setMessage({ text: 'Stock threshold updated successfully', type: 'success' });
        fetchConfig();
      } else {
        const data = await res.json();
        setMessage({ text: data.error || 'Failed to update threshold', type: 'error' });
      }
    } catch (err) {
      setMessage({ text: 'Failed to update threshold', type: 'error' });
    }
  };

  const handleUpdateThreshold = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setMessage(null);
    const formData = new FormData(e.currentTarget);
    const threshold = parseFloat(formData.get('threshold') as string);
    try {
      const res = await authFetch('/api/admin/threshold', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ threshold })
      });
      if (res.ok) {
        setMessage({ text: 'Stock threshold updated successfully', type: 'success' });
        fetchConfig();
      } else {
        const data = await res.json();
        setMessage({ text: data.error || 'Failed to update threshold', type: 'error' });
      }
    } catch (err) {
      setMessage({ text: 'Failed to update threshold', type: 'error' });
    }
  };

  const handleSupply = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setMessage(null);
    if (!user) return;
    const formData = new FormData(e.currentTarget);
    const quantityKg = parseFloat(formData.get('quantity') as string);
    try {
      const res = await authFetch('/api/admin/supply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.id, quantityKg })
      });
      if (res.ok) {
        setMessage({ text: 'Supply recorded successfully', type: 'success' });
        fetchConfig();
        fetchAnalytics();
        (e.target as HTMLFormElement).reset();
      } else {
        const data = await res.json();
        setMessage({ text: data.error || 'Failed to record supply', type: 'error' });
      }
    } catch (err) {
      setMessage({ text: 'Failed to record supply', type: 'error' });
    }
  };

  if (isAuthPage) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="bg-white p-8 rounded-3xl shadow-xl border border-slate-100 w-full max-w-md"
        >
          <div className="flex flex-col items-center mb-8">
            <div className="p-4 bg-orange-50 text-orange-600 rounded-2xl mb-4">
              <Fuel size={40} />
            </div>
            <h1 className="text-2xl font-bold text-slate-900">Internal Access</h1>
            <p className="text-slate-500 text-center mt-2">Enter your credentials to access the management system.</p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Email Address</label>
              <input 
                name="email"
                type="email" 
                required
                onChange={() => setMessage(null)}
                placeholder="e.g. admin@gas.com"
                className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-orange-500 focus:border-transparent transition-all outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Password</label>
              <input 
                name="password"
                type="password" 
                required
                onChange={() => setMessage(null)}
                placeholder="••••••••"
                className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-orange-500 focus:border-transparent transition-all outline-none"
              />
            </div>
            <button 
              type="submit"
              disabled={loading}
              className="w-full bg-orange-600 hover:bg-orange-700 text-white font-bold py-3 rounded-xl transition-all shadow-lg shadow-orange-200 disabled:opacity-50"
            >
              {loading ? 'Authenticating...' : 'Sign In'}
            </button>
          </form>

          {message && (
            <p className={`mt-4 text-center text-sm ${message.type === 'error' ? 'text-red-500' : 'text-green-500'}`}>
              {message.text}
            </p>
          )}

          <button 
            onClick={() => setIsAuthPage(false)}
            className="w-full mt-4 text-slate-400 text-sm hover:text-slate-600 transition-colors"
          >
            Cancel
          </button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans">
      {/* Header */}
      <header className="bg-white border-b border-slate-100 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-orange-600 text-white rounded-lg">
              <Fuel size={20} />
            </div>
            <span className="font-bold text-xl tracking-tight">GAS STATION</span>
          </div>
          
          {user ? (
            <div className="flex items-center gap-4">
              <div className="hidden sm:block text-right">
                <p className="text-sm font-bold text-slate-900">{user.email}</p>
                <p className="text-xs text-slate-500 uppercase tracking-widest">{user.role}</p>
              </div>
              <button 
                onClick={() => setUser(null)}
                className="p-2 text-slate-400 hover:text-red-500 transition-colors"
              >
                <LogOut size={20} />
              </button>
            </div>
          ) : (
            <button 
              onClick={() => setIsAuthPage(true)}
              className="px-4 py-2 bg-slate-900 text-white rounded-lg text-sm font-bold hover:bg-slate-800 transition-all"
            >
              Staff Login
            </button>
          )}
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-8">
        {/* Stock Alert */}
        {config && config.currentStock <= config.minThreshold && (user?.role === 'admin' || user?.role === 'super_admin') && (
          <motion.div 
            animate={{ opacity: [0.5, 1, 0.5] }}
            transition={{ repeat: Infinity, duration: 2 }}
            className="mb-8 p-6 bg-red-50 border-2 border-red-200 rounded-3xl flex items-center gap-4 text-red-700 shadow-lg shadow-red-100"
          >
            <div className="bg-red-100 p-3 rounded-2xl">
              <AlertTriangle size={24} className="text-red-600" />
            </div>
            <div>
              <p className="font-black text-lg uppercase tracking-tight">Critical Low Stock Alert</p>
              <p className="text-red-600/80 font-medium">Current gas level is <span className="font-bold text-red-700">{config.currentStock.toFixed(2)}kg</span>, which is below your <span className="font-bold">{config.minThreshold}kg</span> threshold. Please restock immediately.</p>
            </div>
          </motion.div>
        )}

        {/* Dashboard Stats */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <StatCard 
            title="Current Stock" 
            value={`${config?.currentStock.toFixed(1) || 0} kg`} 
            icon={Database} 
            color="orange"
            subValue={`Threshold: ${config?.minThreshold} kg`}
          />
          <StatCard 
            title="Price per KG" 
            value={`₦${config?.pricePerKg.toLocaleString() || 0}`} 
            icon={DollarSign} 
            color="emerald"
          />
          {(user?.role === 'admin' || user?.role === 'super_admin') && analytics && (
            <>
              <StatCard 
                title="Total Revenue" 
                value={`₦${analytics.totalRevenue.toLocaleString()}`} 
                icon={TrendingUp} 
                color="blue"
              />
              <StatCard 
                title="Total Sold" 
                value={`${analytics.totalKgSold.toFixed(1)} kg`} 
                icon={Package} 
                color="indigo"
              />
            </>
          )}
        </div>

        {/* Main Content Areas */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Navigation Sidebar */}
          <div className="lg:col-span-3 space-y-2">
            <button 
              onClick={() => setActiveTab('sales')}
              className={`w-full flex items-center justify-between p-4 rounded-2xl transition-all ${activeTab === 'sales' ? 'bg-orange-600 text-white shadow-lg shadow-orange-200' : 'bg-white hover:bg-slate-50 text-slate-600'}`}
            >
              <div className="flex items-center gap-3">
                <ShoppingCart size={20} />
                <span className="font-bold">Sales Entry</span>
              </div>
              <ChevronRight size={16} />
            </button>

            {(user?.role === 'admin' || user?.role === 'super_admin') && (
              <>
                <button 
                  onClick={() => setActiveTab('admin')}
                  className={`w-full flex items-center justify-between p-4 rounded-2xl transition-all ${activeTab === 'admin' ? 'bg-orange-600 text-white shadow-lg shadow-orange-200' : 'bg-white hover:bg-slate-50 text-slate-600'}`}
                >
                  <div className="flex items-center gap-3">
                    <Settings size={20} />
                    <span className="font-bold">Admin Controls</span>
                  </div>
                  <ChevronRight size={16} />
                </button>
                <button 
                  onClick={() => setActiveTab('supply')}
                  className={`w-full flex items-center justify-between p-4 rounded-2xl transition-all ${activeTab === 'supply' ? 'bg-orange-600 text-white shadow-lg shadow-orange-200' : 'bg-white hover:bg-slate-50 text-slate-600'}`}
                >
                  <div className="flex items-center gap-3">
                    <Plus size={20} />
                    <span className="font-bold">Restock Gas</span>
                  </div>
                  <ChevronRight size={16} />
                </button>
                <button 
                  onClick={() => setActiveTab('history')}
                  className={`w-full flex items-center justify-between p-4 rounded-2xl transition-all ${activeTab === 'history' ? 'bg-orange-600 text-white shadow-lg shadow-orange-200' : 'bg-white hover:bg-slate-50 text-slate-600'}`}
                >
                  <div className="flex items-center gap-3">
                    <History size={20} />
                    <span className="font-bold">Audit Ledger</span>
                  </div>
                  <ChevronRight size={16} />
                </button>
              </>
            )}

            {user?.role === 'seller' && (
              <button 
                onClick={() => setActiveTab('history')}
                className={`w-full flex items-center justify-between p-4 rounded-2xl transition-all ${activeTab === 'history' ? 'bg-orange-600 text-white shadow-lg shadow-orange-200' : 'bg-white hover:bg-slate-50 text-slate-600'}`}
              >
                <div className="flex items-center gap-3">
                  <History size={20} />
                  <span className="font-bold">Recent Transactions</span>
                </div>
                <ChevronRight size={16} />
              </button>
            )}

            {user?.role === 'super_admin' && (
              <>
                <button 
                  onClick={() => setActiveTab('staff')}
                  className={`w-full flex items-center justify-between p-4 rounded-2xl transition-all ${activeTab === 'staff' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-200' : 'bg-white hover:bg-slate-50 text-slate-600'}`}
                >
                  <div className="flex items-center gap-3">
                    <Users size={20} />
                    <span className="font-bold">Staff Management</span>
                  </div>
                  <ChevronRight size={16} />
                </button>
                <button 
                  onClick={() => setActiveTab('revenue')}
                  className={`w-full flex items-center justify-between p-4 rounded-2xl transition-all ${activeTab === 'revenue' ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-200' : 'bg-white hover:bg-slate-50 text-slate-600'}`}
                >
                  <div className="flex items-center gap-3">
                    <TrendingUp size={20} />
                    <span className="font-bold">Monthly Revenue</span>
                  </div>
                  <ChevronRight size={16} />
                </button>
                <button 
                  onClick={() => setActiveTab('system')}
                  className={`w-full flex items-center justify-between p-4 rounded-2xl transition-all ${activeTab === 'system' ? 'bg-red-600 text-white shadow-lg shadow-red-200' : 'bg-white hover:bg-slate-50 text-slate-600'}`}
                >
                  <div className="flex items-center gap-3">
                    <AlertTriangle size={20} />
                    <span className="font-bold">System Control</span>
                  </div>
                  <ChevronRight size={16} />
                </button>
                <button 
                  onClick={() => setActiveTab('database')}
                  className={`w-full flex items-center justify-between p-4 rounded-2xl transition-all ${activeTab === 'database' ? 'bg-purple-600 text-white shadow-lg shadow-purple-200' : 'bg-white hover:bg-slate-50 text-slate-600'}`}
                >
                  <div className="flex items-center gap-3">
                    <Database size={20} />
                    <span className="font-bold">Database Explorer</span>
                  </div>
                  <ChevronRight size={16} />
                </button>
              </>
            )}
          </div>

          {/* Tab Content */}
          <div className="lg:col-span-9">
            <AnimatePresence mode="wait">
              {activeTab === 'sales' && (
                <motion.div 
                  key="sales"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  className="bg-white p-8 rounded-3xl shadow-sm border border-slate-100"
                >
                  <h2 className="text-2xl font-bold mb-6">Record New Sale</h2>
                  <form onSubmit={handleSale} className="space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-4">
                        <div>
                          <label className="block text-sm font-medium text-slate-700 mb-2">Customer Name</label>
                          <input 
                            name="customerName"
                            type="text" 
                            placeholder="e.g. John Doe"
                            className="w-full px-4 py-4 rounded-2xl border border-slate-200 focus:ring-2 focus:ring-orange-500 outline-none font-medium"
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-slate-700 mb-2">Quantity (KG)</label>
                          <div className="relative">
                            <input 
                              name="quantity"
                              type="number" 
                              step="0.1"
                              required
                              value={saleQuantity}
                              onChange={(e) => setSaleQuantity(e.target.value)}
                              placeholder="0.0"
                              className="w-full pl-4 pr-12 py-4 rounded-2xl border border-slate-200 focus:ring-2 focus:ring-orange-500 outline-none text-xl font-bold"
                            />
                            <span className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 font-bold">KG</span>
                          </div>
                        </div>
                      </div>
                      <div className="bg-slate-50 p-6 rounded-2xl border border-slate-100 flex flex-col justify-center">
                        <div className="mb-4">
                          <p className="text-sm text-slate-500 uppercase font-bold tracking-widest mb-1">Current Price</p>
                          <p className="text-2xl font-black text-slate-900">₦{config?.pricePerKg.toLocaleString() || 0} <span className="text-sm text-slate-400 font-normal">/ kg</span></p>
                        </div>
                        <div className="pt-4 border-t border-slate-200">
                          <p className="text-sm text-slate-500 uppercase font-bold tracking-widest mb-1">Estimated Total</p>
                          <p className="text-4xl font-black text-orange-600">
                            ₦{((parseFloat(saleQuantity) || 0) * (config?.pricePerKg || 0)).toLocaleString()}
                          </p>
                        </div>
                      </div>
                    </div>
                    <button 
                      type="submit"
                      disabled={loading || !user}
                      className="w-full bg-slate-900 hover:bg-slate-800 text-white font-bold py-4 rounded-2xl transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      <ShoppingCart size={20} />
                      {loading ? 'Processing Sale...' : 'Complete Transaction'}
                    </button>
                    {!user && <p className="text-center text-amber-600 text-sm font-medium">Please login to record sales.</p>}
                  </form>
                </motion.div>
              )}

              {activeTab === 'admin' && (user?.role === 'admin' || user?.role === 'super_admin') && (
                <motion.div 
                  key="admin"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  className="space-y-8"
                >
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    <div className="bg-white p-8 rounded-3xl shadow-sm border border-slate-100">
                      <h2 className="text-2xl font-bold mb-6">Price Management</h2>
                      <form onSubmit={handleUpdatePrice} className="space-y-4">
                        <div>
                          <label className="block text-xs font-bold text-slate-400 uppercase tracking-widest mb-2">Price per KG (₦)</label>
                          <input 
                            name="price"
                            type="number" 
                            defaultValue={config?.pricePerKg}
                            step="0.01"
                            className="w-full px-4 py-4 rounded-2xl border border-slate-200 focus:ring-2 focus:ring-blue-500 outline-none font-bold"
                          />
                        </div>
                        <button type="submit" className="w-full py-4 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-2xl transition-all">
                          Update Price
                        </button>
                      </form>
                    </div>

                    <div className="bg-white p-8 rounded-3xl shadow-sm border border-slate-100">
                      <h2 className="text-2xl font-bold mb-6">Inventory Threshold</h2>
                      <form onSubmit={handleUpdateThreshold} className="space-y-4">
                        <div>
                          <label className="block text-xs font-bold text-slate-400 uppercase tracking-widest mb-2">Alert Threshold (kg)</label>
                          <input 
                            name="threshold"
                            type="number" 
                            defaultValue={config?.minThreshold}
                            className="w-full px-4 py-4 rounded-2xl border border-slate-200 focus:ring-2 focus:ring-orange-500 outline-none font-bold"
                          />
                        </div>
                        <button type="submit" className="w-full py-4 bg-orange-600 hover:bg-orange-700 text-white font-bold rounded-2xl transition-all">
                          Update Threshold
                        </button>
                      </form>
                    </div>
                  </div>

                  <div className="bg-white p-8 rounded-3xl shadow-sm border border-slate-100">
                    <h2 className="text-2xl font-bold mb-6">Recent Transactions</h2>
                    <div className="overflow-x-auto -mx-4 px-4">
                      <table className="w-full border-collapse">
                        <thead>
                          <tr className="text-left border-b border-slate-100">
                            <th className="pb-4 px-3 font-bold text-slate-400 uppercase text-[10px] tracking-widest whitespace-nowrap">Date</th>
                            <th className="pb-4 px-3 font-bold text-slate-400 uppercase text-[10px] tracking-widest whitespace-nowrap">Customer</th>
                            <th className="pb-4 px-3 font-bold text-slate-400 uppercase text-[10px] tracking-widest whitespace-nowrap">Seller</th>
                            <th className="pb-4 px-3 font-bold text-slate-400 uppercase text-[10px] tracking-widest text-right whitespace-nowrap">Qty</th>
                            <th className="pb-4 px-3 font-bold text-slate-400 uppercase text-[10px] tracking-widest text-right whitespace-nowrap">Amount</th>
                            {(user?.role === 'admin' || user?.role === 'super_admin') && (
                              <th className="pb-4 px-3 font-bold text-slate-400 uppercase text-[10px] tracking-widest text-right whitespace-nowrap">Actions</th>
                            )}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50">
                          {analytics?.recentSales.map((sale) => (
                            <tr key={sale.id} className="group hover:bg-slate-50/50 transition-colors">
                              <td className="py-4 px-3 text-sm text-slate-600 whitespace-nowrap">
                                {new Date(sale.timestamp).toLocaleDateString()}
                                <span className="block text-[10px] text-slate-400">
                                  {new Date(sale.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                </span>
                              </td>
                              <td className="py-4 px-3 font-medium text-sm max-w-[150px] truncate">
                                {sale.customer_name || 'Walk-in'}
                              </td>
                              <td className="py-4 px-3 text-slate-500 text-xs truncate max-w-[120px]">
                                {sale.seller_email.split('@')[0]}
                              </td>
                              <td className="py-4 px-3 text-right font-bold text-sm whitespace-nowrap">
                                {sale.quantity_kg.toFixed(1)} <span className="text-[10px] text-slate-400 font-normal uppercase">kg</span>
                              </td>
                              <td className="py-4 px-3 text-right font-bold text-sm text-emerald-600 whitespace-nowrap">
                                ₦{sale.total_amount.toLocaleString()}
                              </td>
                              {(user?.role === 'admin' || user?.role === 'super_admin') && (
                                <td className="py-4 px-3 text-right">
                                  <button 
                                    onClick={async () => {
                                      if (!confirm(`Are you sure you want to delete sale #${sale.id}? This will restore ${sale.quantity_kg}kg to inventory.`)) return;
                                      try {
                                        const res = await authFetch(`/api/sales/${sale.id}`, { method: 'DELETE' });
                                        if (res.ok) {
                                          setMessage({ type: 'success', text: 'Sale deleted and inventory restored' });
                                          fetchAnalytics();
                                          fetchConfig();
                                        } else {
                                          const err = await res.json();
                                          setMessage({ type: 'error', text: err.error || 'Failed to delete sale' });
                                        }
                                      } catch (err) {
                                        setMessage({ type: 'error', text: 'Network error' });
                                      }
                                    }}
                                    className="p-2 text-red-600 hover:bg-red-50 rounded-xl transition-colors"
                                    title="Delete wrong payment"
                                  >
                                    <Minus size={16} />
                                  </button>
                                </td>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </motion.div>
              )}

              {activeTab === 'supply' && (user?.role === 'admin' || user?.role === 'super_admin') && (
                <motion.div 
                  key="supply"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  className="bg-white p-8 rounded-3xl shadow-sm border border-slate-100"
                >
                  <h2 className="text-2xl font-bold mb-6">Record Supply Delivery</h2>
                  <form onSubmit={handleSupply} className="space-y-6">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-2">Delivered Quantity (KG)</label>
                      <input 
                        name="quantity"
                        type="number" 
                        step="0.1"
                        required
                        className="w-full px-4 py-4 rounded-2xl border border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none text-xl font-bold"
                      />
                    </div>
                    <button type="submit" className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-4 rounded-2xl transition-all flex items-center justify-center gap-2">
                      <Plus size={20} />
                      Record Delivery
                    </button>
                  </form>
                </motion.div>
              )}

              {(activeTab === 'history' && (user?.role === 'admin' || user?.role === 'super_admin' || user?.role === 'seller')) && (
                <motion.div 
                  key="history"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  className="bg-white p-8 rounded-3xl shadow-sm border border-slate-100"
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
                    <h2 className="text-2xl font-bold">{user?.role === 'seller' ? 'Recent Transactions' : 'Inventory Audit Ledger'}</h2>
                    <div className="relative">
                      <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                      <input 
                        type="text"
                        placeholder="Search date, customer, or type..."
                        value={historySearch}
                        onChange={(e) => setHistorySearch(e.target.value)}
                        className="pl-12 pr-4 py-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none w-full md:w-80 text-sm"
                      />
                    </div>
                  </div>
                  
                  <div className="space-y-4">
                    {analytics?.ledger
                      .filter(entry => {
                        const search = historySearch.toLowerCase();
                        const dateStr = new Date(entry.timestamp).toLocaleString().toLowerCase();
                        const customer = (entry.customer_name || '').toLowerCase();
                        const type = entry.type.toLowerCase();
                        const email = (entry.user_email || '').toLowerCase();
                        return dateStr.includes(search) || customer.includes(search) || type.includes(search) || email.includes(search);
                      })
                      .map((entry) => (
                      <div key={entry.id} className="flex items-center justify-between p-4 rounded-2xl bg-slate-50 border border-slate-100">
                        <div className="flex items-center gap-4">
                          <div className={`p-2 rounded-lg ${
                            entry.type === 'sale' ? 'bg-red-50 text-red-600' : 
                            entry.type === 'supply' ? 'bg-green-50 text-green-600' : 
                            'bg-blue-50 text-blue-600'
                          }`}>
                            {entry.type === 'sale' ? <Minus size={16} /> : entry.type === 'supply' ? <Plus size={16} /> : <Settings size={16} />}
                          </div>
                          <div>
                            <p className="font-bold capitalize">
                              {entry.type} - {Math.abs(entry.quantity)} kg 
                              {entry.type === 'sale' && entry.customer_name && ` (Customer: ${entry.customer_name})`}
                            </p>
                            <p className="text-xs text-slate-400">{new Date(entry.timestamp).toLocaleString()} • {entry.user_email}</p>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="text-xs text-slate-400 uppercase tracking-widest font-bold">New Stock</p>
                          <p className="font-bold text-slate-900">{entry.new_stock.toFixed(1)} kg</p>
                        </div>
                      </div>
                    ))}
                    {analytics?.ledger.length === 0 && (
                      <div className="py-12 text-center text-slate-400 border-2 border-dashed border-slate-100 rounded-2xl">
                        No transactions found.
                      </div>
                    )}
                  </div>
                </motion.div>
              )}
              {activeTab === 'database' && user?.role === 'super_admin' && (
                <DatabaseExplorer authFetch={authFetch} />
              )}
              {activeTab === 'staff' && user?.role === 'super_admin' && (
                <StaffManagement authFetch={authFetch} />
              )}
              {activeTab === 'revenue' && (user?.role === 'super_admin' || user?.role === 'admin') && (
                <RevenueReports authFetch={authFetch} />
              )}
              {activeTab === 'system' && user?.role === 'super_admin' && (
                <SystemControl authFetch={authFetch} config={config} fetchConfig={fetchConfig} />
              )}
            </AnimatePresence>
          </div>
        </div>
      </main>

      {/* Footer & Hidden Access */}
      <footer 
        onClick={handleFooterClick}
        className="mt-auto py-8 border-t border-slate-100 cursor-default select-none"
      >
        <div className="max-w-7xl mx-auto px-4 flex flex-col items-center gap-2">
          <p className="text-slate-400 text-sm">© 2026 Gas Station Record Management System</p>
          <div className="flex gap-4">
            <span className="w-1 h-1 rounded-full bg-slate-200"></span>
            <span className="w-1 h-1 rounded-full bg-slate-200"></span>
            <span className="w-1 h-1 rounded-full bg-slate-200"></span>
          </div>
        </div>
      </footer>

      {/* Notifications */}
      <AnimatePresence>
        {config?.isPaused && (
          <motion.div 
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            className="fixed top-20 left-1/2 -translate-x-1/2 px-6 py-2 bg-red-600 text-white rounded-full shadow-lg z-50 flex items-center gap-2 font-bold"
          >
            <AlertTriangle size={16} />
            SYSTEM PAUSED
          </motion.div>
        )}
        {message && (
          <motion.div 
            initial={{ opacity: 0, y: 50 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9 }}
            className={`fixed bottom-8 right-8 px-6 py-4 rounded-2xl shadow-2xl z-50 flex items-center gap-3 border ${
              message.type === 'success' ? 'bg-emerald-600 border-emerald-500 text-white' : 'bg-red-600 border-red-500 text-white'
            }`}
          >
            {message.type === 'success' ? <TrendingUp size={20} /> : <AlertTriangle size={20} />}
            <span className="font-bold">{message.text}</span>
            <button onClick={() => setMessage(null)} className="ml-4 opacity-70 hover:opacity-100 transition-opacity">
              <Plus size={16} className="rotate-45" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

const DatabaseExplorer = ({ authFetch }: { authFetch: any }) => {
  const [tables] = useState(['users', 'settings', 'inventory', 'sales', 'supply', 'inventory_ledger']);
  const [selectedTable, setSelectedTable] = useState('users');
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [editingRow, setEditingRow] = useState<any | null>(null);
  const [isAdding, setIsAdding] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch(`/api/super/tables/${selectedTable}`);
      const json = await res.json();
      setData(json);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [selectedTable, authFetch]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleDelete = async (id: any) => {
    if (!confirm('Are you sure you want to delete this record?')) return;
    try {
      await authFetch(`/api/super/tables/${selectedTable}/${id}`, { method: 'DELETE' });
      fetchData();
    } catch (err) {
      console.error(err);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const formData = new FormData(e.target as HTMLFormElement);
    const payload = Object.fromEntries(formData.entries());
    
    const method = editingRow ? 'PUT' : 'POST';
    const url = editingRow 
      ? `/api/super/tables/${selectedTable}/${selectedTable === 'settings' ? editingRow.key : editingRow.id}`
      : `/api/super/tables/${selectedTable}`;

    try {
      await authFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      setEditingRow(null);
      setIsAdding(false);
      fetchData();
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-white p-8 rounded-3xl shadow-sm border border-slate-100"
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <h2 className="text-2xl font-bold">Database Explorer</h2>
          <p className="text-slate-500 text-sm">Directly manage system tables and records.</p>
        </div>
        <div className="flex gap-2">
          <select 
            value={selectedTable}
            onChange={(e) => setSelectedTable(e.target.value)}
            className="px-4 py-2 rounded-xl border border-slate-200 bg-white font-medium outline-none focus:ring-2 focus:ring-purple-500"
          >
            {tables.map(t => <option key={t} value={t}>{t}</option>)}
          </select>
          <button 
            onClick={() => { setEditingRow(null); setIsAdding(true); }}
            className="px-4 py-2 bg-purple-600 text-white rounded-xl font-bold flex items-center gap-2 hover:bg-purple-700 transition-all"
          >
            <Plus size={18} /> Add Record
          </button>
        </div>
      </div>

      {(isAdding || editingRow) && (
        <div className="mb-8 p-6 bg-slate-50 rounded-2xl border border-slate-200">
          <h3 className="font-bold mb-4">{editingRow ? 'Edit Record' : 'Add New Record'}</h3>
          <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {data.length > 0 && Object.keys(data[0]).map(key => (
              <div key={key}>
                <label className="block text-xs font-bold text-slate-400 uppercase mb-1">{key}</label>
                <input 
                  name={key}
                  defaultValue={editingRow ? editingRow[key] : ''}
                  disabled={editingRow && (key === 'id' || key === 'key')}
                  className="w-full px-4 py-2 rounded-lg border border-slate-200 outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>
            ))}
            <div className="md:col-span-2 lg:col-span-3 flex gap-2 mt-4">
              <button type="submit" className="px-6 py-2 bg-purple-600 text-white rounded-lg font-bold">Save Changes</button>
              <button type="button" onClick={() => { setEditingRow(null); setIsAdding(false); }} className="px-6 py-2 bg-slate-200 text-slate-600 rounded-lg font-bold">Cancel</button>
            </div>
          </form>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full border-collapse">
          <thead>
            <tr className="text-left border-b border-slate-100">
              {data.length > 0 && Object.keys(data[0]).map(key => (
                <th key={key} className="pb-4 px-3 font-bold text-slate-400 uppercase text-[10px] tracking-widest whitespace-nowrap">{key}</th>
              ))}
              <th className="pb-4 px-3 font-bold text-slate-400 uppercase text-[10px] tracking-widest text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {loading ? (
              <tr><td colSpan={10} className="py-8 text-center text-slate-400">Loading data...</td></tr>
            ) : data.map((row, idx) => (
              <tr key={idx} className="hover:bg-slate-50/50 transition-colors">
                {Object.values(row).map((val: any, i) => (
                  <td key={i} className="py-4 px-3 text-sm text-slate-600 truncate max-w-[200px]">{String(val)}</td>
                ))}
                <td className="py-4 px-3 text-right">
                  <div className="flex justify-end gap-2">
                    <button onClick={() => { setEditingRow(row); setIsAdding(false); }} className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"><Settings size={14} /></button>
                    <button onClick={() => handleDelete(selectedTable === 'settings' ? row.key : row.id)} className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg transition-colors"><Minus size={14} /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </motion.div>
  );
};

const StaffManagement = ({ authFetch }: { authFetch: any }) => {
  const [staff, setStaff] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [editingStaff, setEditingStaff] = useState<any | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<number | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ text: string, type: 'success' | 'error' } | null>(null);

  const fetchStaff = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/super/tables/users');
      const data = await res.json();
      setStaff(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    fetchStaff();
  }, [fetchStaff]);

  const handleDelete = async (id: number) => {
    try {
      const res = await authFetch(`/api/super/tables/users/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setStatusMsg({ text: 'Staff member deleted successfully', type: 'success' });
        setDeleteConfirm(null);
        fetchStaff();
      } else {
        const data = await res.json();
        setStatusMsg({ text: data.error || 'Failed to delete staff member', type: 'error' });
      }
    } catch (err) {
      console.error(err);
      setStatusMsg({ text: 'Failed to delete staff member', type: 'error' });
    }
    setTimeout(() => setStatusMsg(null), 3000);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const formData = new FormData(e.target as HTMLFormElement);
    const payload = Object.fromEntries(formData.entries());
    
    const method = editingStaff ? 'PUT' : 'POST';
    const url = editingStaff 
      ? `/api/super/tables/users/${editingStaff.id}`
      : `/api/super/tables/users`;

    try {
      const res = await authFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        setStatusMsg({ text: 'Staff member saved successfully', type: 'success' });
        setEditingStaff(null);
        setIsAdding(false);
        fetchStaff();
      } else {
        const data = await res.json();
        setStatusMsg({ text: data.error || 'Failed to save staff member', type: 'error' });
      }
    } catch (err) {
      console.error(err);
      setStatusMsg({ text: 'Failed to save staff member', type: 'error' });
    }
    setTimeout(() => setStatusMsg(null), 3000);
  };

  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-white p-8 rounded-3xl shadow-sm border border-slate-100"
    >
      <div className="flex items-center justify-between mb-8">
        <div>
          <h2 className="text-2xl font-bold">Staff Management</h2>
          <p className="text-slate-500 text-sm">Create, edit, and remove system users.</p>
        </div>
        <button 
          onClick={() => { setEditingStaff(null); setIsAdding(true); }}
          className="px-6 py-3 bg-indigo-600 text-white rounded-2xl font-bold flex items-center gap-2 hover:bg-indigo-700 transition-all"
        >
          <Plus size={20} /> Add Staff
        </button>
      </div>

      {statusMsg && (
        <div className={`mb-6 p-4 rounded-2xl flex items-center gap-3 ${
          statusMsg.type === 'success' ? 'bg-green-50 text-green-700 border border-green-100' : 'bg-red-50 text-red-700 border border-red-100'
        }`}>
          {statusMsg.type === 'success' ? <CheckCircle size={18} /> : <AlertCircle size={18} />}
          <span className="font-bold text-sm">{statusMsg.text}</span>
        </div>
      )}

      {deleteConfirm && (
        <div className="mb-8 p-6 bg-red-50 rounded-2xl border border-red-100 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-red-100 text-red-600 rounded-xl">
              <AlertCircle size={24} />
            </div>
            <div>
              <h3 className="font-bold text-red-900">Confirm Deletion</h3>
              <p className="text-sm text-red-700">Are you sure you want to delete this staff member? This action cannot be undone.</p>
            </div>
          </div>
          <div className="flex gap-3">
            <button 
              onClick={() => handleDelete(deleteConfirm)}
              className="px-6 py-2 bg-red-600 text-white rounded-xl font-bold hover:bg-red-700 transition-all"
            >
              Confirm Delete
            </button>
            <button 
              onClick={() => setDeleteConfirm(null)}
              className="px-6 py-2 bg-white text-slate-600 border border-slate-200 rounded-xl font-bold hover:bg-slate-50 transition-all"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {(isAdding || editingStaff) && (
        <div className="mb-8 p-6 bg-slate-50 rounded-2xl border border-slate-200">
          <h3 className="font-bold mb-4">{editingStaff ? 'Edit Staff Member' : 'Add New Staff Member'}</h3>
          <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-400 uppercase mb-1">Email Address</label>
              <input 
                name="email"
                type="email"
                required
                defaultValue={editingStaff?.email || ''}
                className="w-full px-4 py-2 rounded-xl border border-slate-200 outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-400 uppercase mb-1">Password</label>
              <input 
                name="password"
                type="text"
                required
                defaultValue={editingStaff?.password || ''}
                className="w-full px-4 py-2 rounded-xl border border-slate-200 outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-400 uppercase mb-1">Role</label>
              <select 
                name="role"
                defaultValue={editingStaff?.role || 'seller'}
                className="w-full px-4 py-2 rounded-xl border border-slate-200 outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
              >
                <option value="seller">Seller</option>
                <option value="admin">Admin</option>
                <option value="super_admin">Super Admin</option>
              </select>
            </div>
            <div className="md:col-span-3 flex gap-2 mt-4">
              <button type="submit" className="px-6 py-2 bg-indigo-600 text-white rounded-xl font-bold">Save Staff</button>
              <button type="button" onClick={() => { setEditingStaff(null); setIsAdding(false); }} className="px-6 py-2 bg-slate-200 text-slate-600 rounded-xl font-bold">Cancel</button>
            </div>
          </form>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full border-collapse">
          <thead>
            <tr className="text-left border-b border-slate-100">
              <th className="pb-4 px-3 font-bold text-slate-400 uppercase text-[10px] tracking-widest">ID</th>
              <th className="pb-4 px-3 font-bold text-slate-400 uppercase text-[10px] tracking-widest">Email</th>
              <th className="pb-4 px-3 font-bold text-slate-400 uppercase text-[10px] tracking-widest">Role</th>
              <th className="pb-4 px-3 font-bold text-slate-400 uppercase text-[10px] tracking-widest">Password</th>
              <th className="pb-4 px-3 font-bold text-slate-400 uppercase text-[10px] tracking-widest text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {loading ? (
              <tr><td colSpan={5} className="py-8 text-center text-slate-400">Loading staff...</td></tr>
            ) : staff.map((member) => (
              <tr key={member.id} className="hover:bg-slate-50/50 transition-colors">
                <td className="py-4 px-3 text-sm text-slate-400">#{member.id}</td>
                <td className="py-4 px-3 text-sm font-bold text-slate-700">{member.email}</td>
                <td className="py-4 px-3">
                  <span className={`px-2 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider ${
                    member.role === 'super_admin' ? 'bg-purple-100 text-purple-600' :
                    member.role === 'admin' ? 'bg-blue-100 text-blue-600' :
                    'bg-slate-100 text-slate-600'
                  }`}>
                    {member.role.replace('_', ' ')}
                  </span>
                </td>
                <td className="py-4 px-3 text-sm text-slate-500 font-mono">{member.password}</td>
                <td className="py-4 px-3 text-right">
                  <div className="flex justify-end gap-2">
                    <button 
                      onClick={() => { setEditingStaff(member); setIsAdding(false); }}
                      className="p-2 text-blue-600 hover:bg-blue-50 rounded-xl transition-colors"
                    >
                      <Settings size={16} />
                    </button>
                    {member.role !== 'super_admin' && (
                      <button 
                        onClick={() => setDeleteConfirm(member.id)}
                        className="p-2 text-red-600 hover:bg-red-50 rounded-xl transition-colors"
                        title="Delete Staff Account"
                      >
                        <Minus size={16} />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </motion.div>
  );
};

const RevenueReports = ({ authFetch }: { authFetch: any }) => {
  const [monthlyData, setMonthlyData] = useState<any[]>([]);
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null);
  const [monthDetails, setMonthDetails] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  const fetchMonthlyRevenue = useCallback(async () => {
    try {
      const res = await authFetch('/api/super/revenue/monthly');
      const data = await res.json();
      setMonthlyData(data);
    } catch (err) {
      console.error(err);
    }
  }, [authFetch]);

  const fetchMonthDetails = useCallback(async (month: string) => {
    setLoading(true);
    try {
      const res = await authFetch(`/api/super/revenue/month/${month}`);
      const data = await res.json();
      setMonthDetails(data);
      setSelectedMonth(month);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    fetchMonthlyRevenue();
  }, [fetchMonthlyRevenue]);

  const filteredData = monthlyData.filter(item => {
    const date = new Date(item.month + '-01');
    const monthName = date.toLocaleDateString('en-US', { month: 'long' }).toLowerCase();
    const year = date.getFullYear().toString();
    const search = searchTerm.toLowerCase();
    return monthName.includes(search) || year.includes(search) || item.month.includes(search);
  });

  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-8"
    >
      <div className="bg-white p-8 rounded-3xl shadow-sm border border-slate-100">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
          <h2 className="text-2xl font-bold">Monthly Revenue Summary</h2>
          <div className="relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
            <input 
              type="text"
              placeholder="Search month or year (e.g. March 2026)"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-12 pr-4 py-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-emerald-500 outline-none w-full md:w-80 text-sm"
            />
          </div>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredData.map((item) => (
            <button 
              key={item.month}
              onClick={() => fetchMonthDetails(item.month)}
              className={`p-6 rounded-2xl border transition-all text-left ${selectedMonth === item.month ? 'bg-emerald-50 border-emerald-200 ring-2 ring-emerald-500' : 'bg-slate-50 border-slate-100 hover:border-emerald-200'}`}
            >
              <p className="text-sm font-bold text-slate-400 uppercase tracking-widest">{new Date(item.month + '-01').toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</p>
              <h3 className="text-2xl font-black text-slate-900 mt-1">₦{item.revenue.toLocaleString()}</h3>
              <div className="flex justify-between mt-4 text-xs font-medium text-slate-500">
                <span>{item.total_kg.toFixed(1)} kg sold</span>
                <span>{item.transaction_count} sales</span>
              </div>
            </button>
          ))}
          {filteredData.length === 0 && (
            <div className="col-span-full py-12 text-center text-slate-400 border-2 border-dashed border-slate-100 rounded-2xl">
              {searchTerm ? `No results found for "${searchTerm}"` : 'No revenue data available yet.'}
            </div>
          )}
        </div>
      </div>

      {selectedMonth && (
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="bg-white p-8 rounded-3xl shadow-sm border border-slate-100"
        >
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-2xl font-bold">Details for {new Date(selectedMonth + '-01').toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</h2>
            <button onClick={() => setSelectedMonth(null)} className="text-slate-400 hover:text-slate-600">Close</button>
          </div>
          {loading ? (
            <div className="py-12 text-center text-slate-400">Loading details...</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="text-left border-b border-slate-100">
                    <th className="pb-4 px-3 font-bold text-slate-400 uppercase text-[10px] tracking-widest">Date</th>
                    <th className="pb-4 px-3 font-bold text-slate-400 uppercase text-[10px] tracking-widest">Customer</th>
                    <th className="pb-4 px-3 font-bold text-slate-400 uppercase text-[10px] tracking-widest">Seller</th>
                    <th className="pb-4 px-3 font-bold text-slate-400 uppercase text-[10px] tracking-widest text-right">Qty</th>
                    <th className="pb-4 px-3 font-bold text-slate-400 uppercase text-[10px] tracking-widest text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {monthDetails.map((sale) => (
                    <tr key={sale.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="py-4 px-3 text-sm text-slate-600">
                        {new Date(sale.timestamp).toLocaleDateString()}
                      </td>
                      <td className="py-4 px-3 font-medium text-sm">
                        {sale.customer_name}
                      </td>
                      <td className="py-4 px-3 text-slate-500 text-xs">
                        {sale.seller_email}
                      </td>
                      <td className="py-4 px-3 text-right font-bold text-sm">
                        {sale.quantity_kg.toFixed(1)} kg
                      </td>
                      <td className="py-4 px-3 text-right font-bold text-sm text-emerald-600">
                        ₦{sale.total_amount.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </motion.div>
      )}
    </motion.div>
  );
};

const SystemControl = ({ authFetch, config, fetchConfig }: { authFetch: any, config: any, fetchConfig: any }) => {
  const [loading, setLoading] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ text: string, type: 'success' | 'error' } | null>(null);

  const handleTogglePause = async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/super/pause', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paused: !config.isPaused })
      });
      if (res.ok) {
        setStatusMsg({ text: `System ${!config.isPaused ? 'paused' : 'resumed'} successfully`, type: 'success' });
        fetchConfig();
      } else {
        setStatusMsg({ text: 'Failed to toggle system status', type: 'error' });
      }
    } catch (err) {
      console.error(err);
      setStatusMsg({ text: 'Failed to toggle system status', type: 'error' });
    } finally {
      setLoading(false);
      setTimeout(() => setStatusMsg(null), 3000);
    }
  };

  const handleReset = async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/super/reset', { method: 'POST' });
      if (res.ok) {
        setStatusMsg({ text: 'System has been factory reset successfully. Reloading...', type: 'success' });
        fetchConfig();
        setTimeout(() => {
          window.location.reload();
        }, 2000);
      } else {
        const data = await res.json();
        setStatusMsg({ text: data.error || 'Failed to reset system', type: 'error' });
      }
    } catch (err) {
      console.error(err);
      setStatusMsg({ text: 'Failed to reset system', type: 'error' });
    } finally {
      setLoading(false);
      setShowResetConfirm(false);
      setTimeout(() => setStatusMsg(null), 3000);
    }
  };

  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-8"
    >
      {statusMsg && (
        <div className={`p-4 rounded-2xl flex items-center gap-3 ${
          statusMsg.type === 'success' ? 'bg-green-50 text-green-700 border border-green-100' : 'bg-red-50 text-red-700 border border-red-100'
        }`}>
          {statusMsg.type === 'success' ? <CheckCircle size={18} /> : <AlertCircle size={18} />}
          <span className="font-bold text-sm">{statusMsg.text}</span>
        </div>
      )}

      {showResetConfirm && (
        <div className="p-8 bg-red-50 rounded-3xl border border-red-100">
          <div className="flex items-center gap-6 mb-6">
            <div className="p-4 bg-red-100 text-red-600 rounded-2xl">
              <AlertTriangle size={32} />
            </div>
            <div>
              <h3 className="text-2xl font-bold text-red-900">Factory Reset Confirmation</h3>
              <p className="text-red-700">
                CRITICAL ACTION: This will delete ALL sales, supply records, inventory logs, and ALL staff accounts (except yours). 
                Inventory will be reset to 0. This action is irreversible.
              </p>
            </div>
          </div>
          <div className="flex gap-4">
            <button 
              onClick={handleReset}
              disabled={loading}
              className="px-8 py-3 bg-red-600 text-white rounded-xl font-bold hover:bg-red-700 transition-all shadow-lg shadow-red-200"
            >
              {loading ? 'Resetting...' : 'Yes, Wipe Everything'}
            </button>
            <button 
              onClick={() => setShowResetConfirm(false)}
              disabled={loading}
              className="px-8 py-3 bg-white text-slate-600 border border-slate-200 rounded-xl font-bold hover:bg-slate-50 transition-all"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="bg-white p-8 rounded-3xl shadow-sm border border-slate-100">
        <h2 className="text-2xl font-bold mb-2">System Control Panel</h2>
        <p className="text-slate-500 mb-8">Manage the global state and data integrity of the gas station system.</p>
        
        <div className="flex flex-col md:flex-row gap-6">
          <div className={`flex-1 p-8 rounded-3xl border-2 flex flex-col items-center justify-center text-center transition-all ${config?.isPaused ? 'bg-red-50 border-red-200' : 'bg-emerald-50 border-emerald-200'}`}>
            <div className={`p-4 rounded-2xl mb-4 ${config?.isPaused ? 'bg-red-100 text-red-600' : 'bg-emerald-100 text-emerald-600'}`}>
              <Pause size={32} />
            </div>
            <h3 className="text-xl font-bold mb-2">System is {config?.isPaused ? 'PAUSED' : 'ACTIVE'}</h3>
            <p className="text-sm text-slate-500 mb-6">
              {config?.isPaused 
                ? 'All sales and transactions are currently blocked. Staff cannot record new sales.' 
                : 'The system is running normally. All staff can record sales and deliveries.'}
            </p>
            <button 
              onClick={handleTogglePause}
              disabled={loading}
              className={`px-8 py-3 rounded-xl font-bold transition-all shadow-lg ${config?.isPaused ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-200' : 'bg-red-600 hover:bg-red-700 text-white shadow-red-200'}`}
            >
              {loading ? 'Processing...' : config?.isPaused ? 'Resume System' : 'Pause System'}
            </button>
          </div>

          <div className="flex-1 p-8 rounded-3xl border-2 border-slate-100 bg-white flex flex-col items-center justify-center text-center">
            <div className="p-4 rounded-2xl mb-4 bg-slate-100 text-slate-600">
              <RefreshCw size={32} />
            </div>
            <h3 className="text-xl font-bold mb-2">Factory Reset</h3>
            <p className="text-sm text-slate-500 mb-6">
              Completely wipe the system database. This removes all transactions, inventory history, and staff accounts. Use only for end-of-year clearing.
            </p>
            <button 
              onClick={() => setShowResetConfirm(true)}
              disabled={loading || showResetConfirm}
              className="px-8 py-3 bg-slate-900 hover:bg-black text-white rounded-xl font-bold transition-all shadow-lg shadow-slate-200"
            >
              Reset All Data
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  );
};
