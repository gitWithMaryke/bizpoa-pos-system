import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api from '../services/api';

const PosContext = createContext(null);

export function PosProvider({ children }) {
  const [settings, setSettings] = useState({
    shop_id: 1,
    shop_name: 'BizPoa POS',
    shop_tagline: 'Simple Kenyan Retail POS',
    currency_code: 'KSH',
    tax_rate: '0.00',
    low_stock_threshold: 5,
    mpesa_transaction_type: 'CustomerPayBillOnline',
    mpesa_paybill: '174379',
    mpesa_till_number: '',
    default_prompt_phone: '',
  });
  const [shops, setShops] = useState([]);
  const [activeShopId, setActiveShopId] = useState(() => {
    const saved = localStorage.getItem('bizpoa_shop_id');
    return saved ? Number(saved) : null;
  });
  const [user, setUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [authNotice, setAuthNotice] = useState('');
  const [activeShift, setActiveShift] = useState(null);
  const [globalSearch, setGlobalSearch] = useState('');
  const [cart, setCart] = useState([]);
  const [lowStockCount, setLowStockCount] = useState(0);
  const [todayIncome, setTodayIncome] = useState(0);
  const [todaySalesCount, setTodaySalesCount] = useState(0);
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [shopVersion, setShopVersion] = useState(0);

  const refreshStats = useCallback(async (thresholdOverride) => {
    if (!localStorage.getItem('bizpoa_token')) return;
    try {
      const [productsRes, summaryRes] = await Promise.all([
        api.get('products/'),
        api.get('dashboard/summary/'),
      ]);
      const threshold = Number(thresholdOverride ?? settings.low_stock_threshold ?? 5);
      const lowCount = (productsRes.data || []).filter((p) => Number(p.stock) <= threshold).length;
      setLowStockCount(lowCount);
      setTodayIncome(Number(summaryRes.data?.revenue_today || 0));
      setTodaySalesCount(Number(summaryRes.data?.sales_today || 0));
      setIsOnline(true);
    } catch {
      setIsOnline(typeof navigator !== 'undefined' ? navigator.onLine : false);
    }
  }, [settings.low_stock_threshold]);

  const refreshContext = useCallback(async () => {
    const token = localStorage.getItem('bizpoa_token');
    if (!token) {
      setUser(null);
      setShops([]);
      setActiveShift(null);
      setAuthChecked(true);
      return;
    }

    try {
      const meRes = await api.get('auth/me/');
      const currentUser = meRes.data?.user || null;
      const availableShops = meRes.data?.shops || [];

      if (!currentUser) {
        localStorage.removeItem('bizpoa_token');
        localStorage.removeItem('bizpoa_shop_id');
        setUser(null);
        setShops([]);
        setActiveShift(null);
        setAuthChecked(true);
        return;
      }

      setUser(currentUser);
      setShops(availableShops);

      if (availableShops.length > 0) {
        const savedId = Number(localStorage.getItem('bizpoa_shop_id'));
        const validSaved = availableShops.some((s) => s.id === savedId);
        const chosenId = validSaved ? savedId : availableShops[0].id;
        localStorage.setItem('bizpoa_shop_id', String(chosenId));
        setActiveShopId(chosenId);
      }

      const [settingsRes, shiftRes] = await Promise.all([
        api.get('settings/'),
        api.get('shifts/current/'),
      ]);

      if (settingsRes.data?.shop_id) {
        localStorage.setItem('bizpoa_shop_id', String(settingsRes.data.shop_id));
        setActiveShopId(settingsRes.data.shop_id);
      }
      setSettings({ ...settingsRes.data, currency_code: 'KSH' });
      setActiveShift(shiftRes.data.shift);
      await refreshStats(settingsRes.data?.low_stock_threshold);
      setIsOnline(true);
    } catch (err) {
      console.error('Failed to load POS settings/shift:', err);
      if (err.response?.status === 401 || err.response?.status === 403) {
        localStorage.removeItem('bizpoa_token');
        localStorage.removeItem('bizpoa_shop_id');
        setUser(null);
        setShops([]);
      }
      setIsOnline(typeof navigator !== 'undefined' ? navigator.onLine : false);
    } finally {
      setAuthChecked(true);
    }
  }, [refreshStats]);

  useEffect(() => {
    refreshContext();
  }, [refreshContext]);

  useEffect(() => {
    const goOnline = () => {
      setIsOnline(true);
      refreshStats();
    };
    const goOffline = () => setIsOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, [refreshStats]);

  const switchShop = useCallback(
    async (shopId) => {
      localStorage.setItem('bizpoa_shop_id', String(shopId));
      setActiveShopId(Number(shopId));
      setCart([]);
      await refreshContext();
      setShopVersion((v) => v + 1);
    },
    [refreshContext]
  );

  const login = useCallback(
    async (username, password) => {
      const res = await api.post('auth/login/', { username, password });
      localStorage.setItem('bizpoa_token', res.data.token);
      setAuthNotice('');
      setUser(res.data.user);
      const userShops = res.data.shops || [];
      setShops(userShops);
      if (userShops.length > 0) {
        localStorage.setItem('bizpoa_shop_id', String(userShops[0].id));
        setActiveShopId(userShops[0].id);
      } else {
        localStorage.removeItem('bizpoa_shop_id');
        setActiveShopId(null);
      }
      setCart([]);
      await refreshContext();
      setShopVersion((v) => v + 1);
      return res.data;
    },
    [refreshContext]
  );

  const logout = useCallback(async () => {
    try {
      await api.post('auth/logout/');
    } catch {
      // Clear local session even if offline
    }
    localStorage.removeItem('bizpoa_token');
    localStorage.removeItem('bizpoa_shop_id');
    setUser(null);
    setShops([]);
    setActiveShopId(null);
    setActiveShift(null);
    setCart([]);
    setLowStockCount(0);
    setTodayIncome(0);
    setTodaySalesCount(0);
    setAuthNotice('You have been logged out successfully.');
    setShopVersion((v) => v + 1);
  }, []);

  const formatMoney = useCallback((amount) => {
    const num = Number(amount || 0);
    return `KES ${num.toLocaleString(undefined, {
      minimumFractionDigits: num % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    })}`;
  }, []);

  const addToCart = useCallback((product) => {
    if (!product || product.stock <= 0) return;
    setCart((prev) => {
      const existing = prev.find((item) => item.id === product.id);
      if (existing) {
        if (existing.quantity >= product.stock) return prev;
        return prev.map((item) =>
          item.id === product.id ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [...prev, { ...product, quantity: 1 }];
    });
  }, []);

  const updateCartQty = useCallback((productId, delta) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.id !== productId) return item;
          const nextQty = item.quantity + delta;
          if (nextQty <= 0) return null;
          if (nextQty > item.stock) return item;
          return { ...item, quantity: nextQty };
        })
        .filter(Boolean)
    );
  }, []);

  const removeFromCart = useCallback((productId) => {
    setCart((prev) => prev.filter((item) => item.id !== productId));
  }, []);

  const clearCart = useCallback(() => setCart([]), []);

  return (
    <PosContext.Provider
      value={{
        settings,
        setSettings,
        shops,
        activeShopId,
        switchShop,
        user,
        authChecked,
        authNotice,
        setAuthNotice,
        login,
        logout,
        activeShift,
        setActiveShift,
        refreshContext,
        refreshStats,
        shopVersion,
        globalSearch,
        setGlobalSearch,
        cart,
        addToCart,
        updateCartQty,
        removeFromCart,
        clearCart,
        formatMoney,
        lowStockCount,
        todayIncome,
        todaySalesCount,
        isOnline,
      }}
    >
      {children}
    </PosContext.Provider>
  );
}

export function usePos() {
  return useContext(PosContext);
}
