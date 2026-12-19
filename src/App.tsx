import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  BarChart3,
  ClipboardList,
  ExternalLink,
  Loader2,
  Printer,
  QrCode,
  Settings,
} from 'lucide-react';
import {
  AppPreferences,
  AuthMode,
  ColorMode,
  FileCategory,
  OrderStatus,
  OwnerTab,
  PrintOrder,
  Shop,
  ShopPricing,
  ShopPrinters,
} from './types';
import { auth, googleProvider, testFirestoreConnection } from './lib/firebase';
import {
  addGuestOrder,
  clearAllLocalData,
  deleteGuestOrder,
  loadAuthMode,
  loadGuestOrders,
  loadGuestShop,
  loadPreferences,
  resetGuestOrdersAndSequence,
  saveAuthMode,
  saveGuestOrders,
  saveGuestShop,
  savePreferences,
  updateGuestOrderStatus,
} from './lib/localStore';
import {
  createShopInFirestore,
  deleteSingleOrderInFirestore,
  fetchOwnerShop,
  migrateGuestShopToFirestore,
  resetAllOrdersInFirestore,
  subscribeShopOrders,
  submitOrderTransaction,
  updateOrderStatusInFirestore,
  updateShopInFirestore,
} from './lib/shopService';
import {
  playClickSound,
  playNewOrderAlert,
  playPopSound,
  playSuccessChime,
  triggerHaptic,
} from './lib/audio';
import { generateSafeId } from './lib/pricing';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { AmbientBackground, ToastBanner } from './components/GlassUI';
import { CelebrationParticles } from './components/CelebrationParticles';
import { OwnerAuthScreen } from './components/OwnerAuthScreen';
import { ShopSetupWizard } from './components/ShopSetupWizard';
import { OrdersTab } from './components/OrdersTab';
import { QrTab } from './components/QrTab';
import { PrintersTab } from './components/PrintersTab';
import { PricingStatsTab } from './components/PricingStatsTab';
import { SettingsTab } from './components/SettingsTab';
import { CustomerShopView } from './components/CustomerShopView';
import { PWAInstallButton } from './components/PWAInstallButton';
import maktabatiIcon from './assets/images/maktabati_icon_1797695839362.jpg';

export default function App() {
  const isOnline = useOnlineStatus();

  // Check if URL opened as direct customer view (?shop=<slug>)
  const [customerSlug, setCustomerSlug] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    const s = params.get('shop')?.trim().toLowerCase();
    return s && /^[a-z0-9-]{2,48}$/.test(s) ? s : null;
  });
  const [previewFromOwner, setPreviewFromOwner] = useState(false);

  // Preferences (persisted instantly)
  const [prefs, setPrefs] = useState<AppPreferences>(() => loadPreferences());

  // Auth & Shop State
  const [authReady, setAuthReady] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>(() => loadAuthMode());
  const [fbUser, setFbUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [shop, setShop] = useState<Shop | null>(null);
  const [shopLoading, setShopLoading] = useState(false);
  const [orders, setOrders] = useState<PrintOrder[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<OwnerTab>('orders');

  // Feedback
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'info' | 'error' } | null>(
    null
  );
  const [burstKey, setBurstKey] = useState(0);
  const knownOrderIdsRef = useRef<Set<string>>(new Set());
  const initialOrdersLoadedRef = useRef(false);
  const toastTimerRef = useRef<number | null>(null);

  const notify = useCallback((msg: string, type: 'success' | 'info' | 'error' = 'success') => {
    setToast({ msg, type });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  const tapFeedback = useCallback(() => {
    playClickSound(prefs.soundEnabled);
    triggerHaptic(10, prefs.hapticsEnabled);
  }, [prefs.soundEnabled, prefs.hapticsEnabled]);

  const celebrate = useCallback(() => {
    playSuccessChime(prefs.soundEnabled);
    triggerHaptic([15, 40, 20], prefs.hapticsEnabled);
    setBurstKey(Date.now());
  }, [prefs.soundEnabled, prefs.hapticsEnabled]);

  // Apply live glass opacity CSS variable
  useEffect(() => {
    document.documentElement.style.setProperty('--glass-opacity', String(prefs.glassOpacity));
    document.documentElement.style.setProperty(
      '--glass-blur',
      `${Math.round(14 + (1 - prefs.glassOpacity) * 16)}px`
    );
  }, [prefs.glassOpacity]);

  const handleUpdatePrefs = useCallback((patch: Partial<AppPreferences>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      savePreferences(next);
      return next;
    });
  }, []);

  // Test Firestore connectivity once on boot
  useEffect(() => {
    testFirestoreConnection().catch(() => {});
  }, []);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFbUser(user);
      if (user) {
        setAuthMode('firebase');
        saveAuthMode('firebase');
        setShopLoading(true);
        try {
          const remoteShop = await fetchOwnerShop(user.uid);
          setShop(remoteShop);
        } catch (err) {
          console.error('Failed loading owner shop:', err);
          notify('تعذّر تحميل بيانات المكتبة من السحابة.', 'error');
        } finally {
          setShopLoading(false);
        }
      } else {
        const storedMode = loadAuthMode();
        if (storedMode === 'guest') {
          setAuthMode('guest');
          setShop(loadGuestShop());
          setOrders(loadGuestOrders());
        } else {
          setAuthMode('signed_out');
          saveAuthMode('signed_out');
          setShop(null);
          setOrders([]);
        }
      }
      setAuthReady(true);
    });
    return unsub;
  }, [notify]);

  // Subscribe to realtime orders for Firebase owner
  useEffect(() => {
    if (customerSlug) return;
    if (authMode !== 'firebase' || !fbUser || !shop) return;

    initialOrdersLoadedRef.current = false;
    knownOrderIdsRef.current = new Set();
    setOrdersLoading(true);

    const unsub = subscribeShopOrders(
      shop.slug,
      fbUser.uid,
      (incoming) => {
        if (initialOrdersLoadedRef.current) {
          const hasNew = incoming.some((o) => !knownOrderIdsRef.current.has(o.id));
          if (hasNew) {
            playNewOrderAlert(prefs.soundEnabled && prefs.newOrderAlertEnabled);
            triggerHaptic([25, 60, 25], prefs.hapticsEnabled);
            notify('وصل طلب طباعة جديد الآن!', 'info');
          }
        } else {
          initialOrdersLoadedRef.current = true;
        }
        knownOrderIdsRef.current = new Set(incoming.map((o) => o.id));
        setOrders(incoming);
        setOrdersLoading(false);
      },
      () => {
        setOrdersLoading(false);
        notify('تعذّر تحديث قائمة الطلبات لحظياً.', 'error');
      }
    );
    return unsub;
  }, [authMode, fbUser, shop, customerSlug, prefs.soundEnabled, prefs.newOrderAlertEnabled, prefs.hapticsEnabled, notify]);

  // Keep guest orders synced if returning from customer preview
  useEffect(() => {
    if (authMode === 'guest' && !customerSlug) {
      setOrders(loadGuestOrders());
      const gs = loadGuestShop();
      if (gs) setShop(gs);
    }
  }, [authMode, customerSlug]);

  // Handlers
  const handleGoogleLogin = async () => {
    setAuthError(null);
    tapFeedback();
    try {
      const res = await signInWithPopup(auth, googleProvider);
      // If user had guest shop data, offer automatic migration cleanly
      const guestShop = loadGuestShop();
      const guestOrders = loadGuestOrders();
      if (guestShop) {
        const remote = await fetchOwnerShop(res.user.uid);
        if (!remote) {
          notify('جاري نقل بيانات وضع الضيف إلى حسابك...', 'info');
          const migrated = await migrateGuestShopToFirestore(
            res.user.uid,
            res.user.displayName || '',
            guestShop,
            guestOrders
          );
          setShop(migrated);
          saveGuestShop(null);
          saveGuestOrders([]);
          celebrate();
          notify('تم ربط حساب Google ونقل بياناتك بنجاح!');
        } else {
          setShop(remote);
        }
      }
    } catch (err) {
      console.error('Google sign-in error:', err);
      setAuthError('لم يكتمل تسجيل الدخول بحساب Google. يمكنك المحاولة مرة أخرى أو الدخول كضيف.');
    }
  };

  const handleGuestLogin = () => {
    playPopSound(prefs.soundEnabled);
    setAuthError(null);
    setAuthMode('guest');
    saveAuthMode('guest');
    setShop(loadGuestShop());
    setOrders(loadGuestOrders());
    notify('تم الدخول في وضع الضيف (الحفظ محلي على جهازك).', 'info');
  };

  const handleCreateShop = async (
    draft: Omit<Shop, 'createdAt' | 'updatedAt' | 'nextOrderSeq'>
  ) => {
    const now = new Date().toISOString();
    if (authMode === 'guest' || !fbUser) {
      const localShop: Shop = {
        ...draft,
        ownerId: 'guest-local',
        nextOrderSeq: 1,
        createdAt: now,
        updatedAt: now,
      };
      saveGuestShop(localShop);
      setShop(localShop);
      setActiveTab('qr');
      celebrate();
      notify('تم إنشاء مكتبتك وتوليد الباركود بنجاح!');
      return;
    }

    const created = await createShopInFirestore(draft, fbUser.displayName || '');
    setShop(created);
    setActiveTab('qr');
    celebrate();
    notify('تم إنشاء مكتبتك على السحابة وتوليد الباركود!');
  };

  const handleAdvanceStatus = async (order: PrintOrder, next: OrderStatus) => {
    tapFeedback();
    if (authMode === 'guest' || !fbUser) {
      const updated = updateGuestOrderStatus(order.id, next);
      setOrders(updated);
    } else if (shop) {
      await updateOrderStatusInFirestore(shop.slug, order.id, order.trackingId, next);
    }
    if (next === 'ready') {
      celebrate();
      notify(`الطلب #${order.orderNumber} جاهز الآن للاستلام!`);
    } else {
      playPopSound(prefs.soundEnabled);
    }
  };

  const handleAddWalkinOrder = async (input: {
    studentName: string;
    studentPhone: string;
    fileName: string;
    fileType: FileCategory;
    pagesCount: number;
    pageRange: string;
    copies: number;
    colorMode: ColorMode;
    duplex: boolean;
    binding: boolean;
    notes: string;
    totalPrice: number;
  }) => {
    if (!shop) return;
    if (authMode === 'guest' || !fbUser) {
      const { order, shop: updatedShop } = addGuestOrder({
        id: generateSafeId('ord'),
        shopSlug: shop.slug,
        ownerId: shop.ownerId,
        trackingId: generateSafeId('trk'),
        source: 'walkin',
        studentName: input.studentName,
        studentPhone: input.studentPhone,
        fileName: input.fileName,
        fileType: input.fileType,
        fileSize: 0,
        fileUrl: '',
        storagePath: '',
        pagesCount: input.pagesCount,
        pageRange: input.pageRange,
        copies: input.copies,
        colorMode: input.colorMode,
        duplex: input.duplex,
        binding: input.binding,
        notes: input.notes,
        totalPrice: input.totalPrice,
      });
      setOrders(loadGuestOrders());
      if (updatedShop) setShop(updatedShop);
      playPopSound(prefs.soundEnabled);
      notify(`تمت إضافة الطلب الحضوري #${order.orderNumber}.`);
      return;
    }

    const res = await submitOrderTransaction({
      shopSlug: shop.slug,
      source: 'walkin',
      studentName: input.studentName,
      studentPhone: input.studentPhone,
      fileName: input.fileName,
      fileType: input.fileType,
      fileSize: 0,
      fileUrl: '',
      storagePath: '',
      pagesCount: input.pagesCount,
      pageRange: input.pageRange,
      copies: input.copies,
      colorMode: input.colorMode,
      duplex: input.duplex,
      binding: input.binding,
      notes: input.notes,
      totalPrice: input.totalPrice,
    });
    playPopSound(prefs.soundEnabled);
    notify(`تمت إضافة الطلب الحضوري #${res.orderNumber}.`);
  };

  const handleDeleteOrder = async (order: PrintOrder) => {
    if (!shop) return;
    if (authMode === 'guest' || !fbUser) {
      setOrders(deleteGuestOrder(order.id));
    } else {
      await deleteSingleOrderInFirestore(shop.slug, order.id, order.trackingId, shop.ownerId);
    }
    playPopSound(prefs.soundEnabled);
    notify(`تم حذف الطلب #${order.orderNumber}.`, 'info');
  };

  const handleSaveShopProfile = async (patch: {
    name: string;
    phone: string;
    location: string;
    logoUrl: string;
  }) => {
    if (!shop) return;
    const updated: Shop = {
      ...shop,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    if (authMode === 'guest' || !fbUser) {
      saveGuestShop(updated);
    } else {
      await updateShopInFirestore(shop.slug, patch);
    }
    setShop(updated);
    notify('تم تحديث بيانات المكتبة بنجاح.');
  };

  const handleResetOrders = async () => {
    if (!shop) return;
    if (authMode === 'guest' || !fbUser) {
      const { orders: empty, shop: updated } = resetGuestOrdersAndSequence();
      setOrders(empty);
      if (updated) setShop(updated);
      playPopSound(prefs.soundEnabled);
      notify('تم تصفير جميع الطلبات وإعادة التسلسل إلى #1.');
      return;
    }

    await resetAllOrdersInFirestore(shop.slug, fbUser.uid);
    setShop((prev) => (prev ? { ...prev, nextOrderSeq: 1 } : prev));
    playPopSound(prefs.soundEnabled);
    notify('تم تصفير جميع الطلبات وإعادة التسلسل إلى #1.');
  };

  const handleSavePrinters = async (printers: ShopPrinters) => {
    if (!shop) return;
    const updated: Shop = { ...shop, printers, updatedAt: new Date().toISOString() };
    if (authMode === 'guest' || !fbUser) {
      saveGuestShop(updated);
    } else {
      await updateShopInFirestore(shop.slug, { printers });
    }
    setShop(updated);
    notify('تم حفظ إعدادات الطابعات بنجاح.');
  };

  const handleSavePricing = async (data: {
    pricing: ShopPricing;
    workingHours: string;
    isOpen: boolean;
  }) => {
    if (!shop) return;
    const updated: Shop = {
      ...shop,
      pricing: data.pricing,
      workingHours: data.workingHours,
      isOpen: data.isOpen,
      updatedAt: new Date().toISOString(),
    };
    if (authMode === 'guest' || !fbUser) {
      saveGuestShop(updated);
    } else {
      await updateShopInFirestore(shop.slug, data);
    }
    setShop(updated);
    notify('تم حفظ التسعيرة وساعات العمل بنجاح.');
  };

  const handleSignOut = async () => {
    try {
      if (fbUser) await signOut(auth);
    } catch {
      // ignore
    }
    setAuthMode('signed_out');
    saveAuthMode('signed_out');
    setShop(null);
    setOrders([]);
    setActiveTab('orders');
    notify('تم تسجيل الخروج.', 'info');
  };

  const handleClearLocal = () => {
    clearAllLocalData();
    if (authMode === 'guest') {
      setShop(null);
      setOrders([]);
      setAuthMode('signed_out');
    }
    notify('تم مسح البيانات المحلية بنجاح.', 'info');
  };

  // Direct Customer View (no login required)
  if (customerSlug) {
    return (
      <div dir="rtl" className="min-h-[100dvh] relative">
        <AmbientBackground />
        <ToastBanner
          message={toast?.msg || null}
          type={toast?.type}
          onClose={() => setToast(null)}
        />
        <CustomerShopView
          slug={customerSlug}
          soundEnabled={prefs.soundEnabled}
          onBackToOwner={
            previewFromOwner
              ? () => {
                  setCustomerSlug(null);
                  setPreviewFromOwner(false);
                }
              : undefined
          }
        />
      </div>
    );
  }

  // Boot / Loading Gate
  if (!authReady || shopLoading) {
    return (
      <div dir="rtl" className="min-h-[100dvh] flex items-center justify-center p-6 relative">
        <AmbientBackground />
        <div className="glass-surface rounded-[28px] p-8 text-center relative z-10">
          <Loader2 className="h-9 w-9 animate-spin text-sky-300 mx-auto mb-3" />
          <p className="text-sm font-semibold text-slate-200">جاري تجهيز مكتبتي...</p>
        </div>
      </div>
    );
  }

  // Owner Auth Screen
  if (authMode === 'signed_out') {
    return (
      <div dir="rtl" className="min-h-[100dvh] relative">
        <AmbientBackground />
        <ToastBanner
          message={toast?.msg || null}
          type={toast?.type}
          onClose={() => setToast(null)}
        />
        <OwnerAuthScreen
          onGoogleLogin={handleGoogleLogin}
          onGuestLogin={handleGuestLogin}
          authError={authError}
        />
      </div>
    );
  }

  // First-time Shop Setup Wizard
  if (!shop) {
    return (
      <div dir="rtl" className="min-h-[100dvh] relative">
        <AmbientBackground />
        <CelebrationParticles burstKey={burstKey} />
        <ToastBanner
          message={toast?.msg || null}
          type={toast?.type}
          onClose={() => setToast(null)}
        />
        <ShopSetupWizard
          ownerId={fbUser?.uid || 'guest-local'}
          isGuest={authMode === 'guest' || !fbUser}
          onComplete={handleCreateShop}
          onCancel={handleSignOut}
        />
      </div>
    );
  }

  const navItems: { key: OwnerTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { key: 'qr', label: 'الباركود', icon: QrCode },
    { key: 'printers', label: 'الطابعات', icon: Printer },
    { key: 'orders', label: 'الطلبات', icon: ClipboardList },
    { key: 'pricing', label: 'الأسعار', icon: BarChart3 },
    { key: 'settings', label: 'الإعدادات', icon: Settings },
  ];

  const isGuest = authMode === 'guest' || !fbUser;
  const openOrdersCount = orders.filter((o) => o.status !== 'picked_up').length;

  return (
    <div dir="rtl" className="min-h-[100dvh] relative overflow-x-clip">
      <AmbientBackground />
      <CelebrationParticles burstKey={burstKey} />
      <ToastBanner
        message={toast?.msg || null}
        type={toast?.type}
        onClose={() => setToast(null)}
      />

      <div className="relative z-10 flex min-h-[100dvh] w-full">
        {/* Desktop Sidebar / Rail (RTL Right side) */}
        <aside className="hidden lg:flex flex-col w-72 shrink-0 p-4 sticky top-0 h-screen no-print">
          <div className="glass-surface-elevated rounded-[28px] h-full p-5 flex flex-col">
            <div className="flex items-center gap-3 pb-5 border-b border-white/10">
              <img
                src={shop.logoUrl || maktabatiIcon}
                alt={shop.name}
                referrerPolicy="no-referrer"
                className="h-12 w-12 rounded-[16px] border border-white/25 object-cover shrink-0"
              />
              <div className="min-w-0">
                <h1 className="text-base font-extrabold text-white truncate">{shop.name}</h1>
                <p className="text-[11px] text-slate-400 truncate">
                  {shop.isOpen ? 'مفتوح للطلبات' : 'مغلق مؤقتاً'} ·{' '}
                  <span className="tabular-nums ltr-isolate">#{shop.nextOrderSeq}</span> التالي
                </p>
              </div>
            </div>

            <nav className="mt-5 space-y-1.5 flex-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      tapFeedback();
                      setActiveTab(item.key);
                    }}
                    className={`w-full rounded-2xl px-4 py-3 text-sm font-bold flex items-center justify-between transition-all cursor-pointer ${
                      active
                        ? 'bg-gradient-to-l from-sky-400 to-teal-400 text-[#04101D] shadow-[0_8px_22px_-8px_rgba(56,189,248,0.65)]'
                        : 'text-slate-200 hover:bg-white/[0.07]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-3">
                      <Icon className="h-5 w-5" />
                      {item.label}
                    </span>
                    {item.key === 'orders' && openOrdersCount > 0 && (
                      <span
                        className={`text-xs tabular-nums font-extrabold px-2 py-0.5 rounded-full ${
                          active ? 'bg-[#04101D]/15 text-[#04101D]' : 'bg-sky-400/20 text-sky-200'
                        }`}
                      >
                        {openOrdersCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="space-y-2.5 pt-4 border-t border-white/10">
              <button
                type="button"
                onClick={() => {
                  tapFeedback();
                  setPreviewFromOwner(true);
                  setCustomerSlug(shop.slug);
                }}
                className="btn-glass-secondary w-full rounded-2xl py-2.5 px-4 text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <ExternalLink className="h-4 w-4 text-sky-300" />
                فتح صفحة الزبون
              </button>
              <PWAInstallButton compact={false} onAction={tapFeedback} />
            </div>
          </div>
        </aside>

        {/* Main Content Area */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Compact Mobile Header */}
          <header className="lg:hidden sticky top-0 z-30 px-3 sm:px-4 pt-safe pb-2 no-print">
            <div className="rounded-[22px] bg-[#061224]/92 backdrop-blur-xl border border-white/15 shadow-xl px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={shop.logoUrl || maktabatiIcon}
                  alt={shop.name}
                  referrerPolicy="no-referrer"
                  className="h-9 w-9 rounded-xl border border-white/25 object-cover shrink-0"
                />
                <div className="min-w-0">
                  <h1 className="text-sm font-extrabold text-white truncate">{shop.name}</h1>
                  <p className="text-[11px] text-slate-400 truncate">
                    {shop.isOpen ? 'مفتوح' : 'مغلق'} · {isGuest ? 'وضع ضيف' : 'مزامنة سحابية'}
                  </p>
                </div>
              </div>
              <PWAInstallButton compact onAction={tapFeedback} />
            </div>
          </header>

          {/* Active Tab Workspace */}
          <main className="flex-1 min-w-0 px-3 sm:px-6 lg:px-8 py-4 sm:py-6 pb-nav-safe lg:pb-8 max-w-6xl w-full mx-auto">
            {activeTab === 'orders' && (
              <OrdersTab
                shop={shop}
                orders={orders}
                loading={ordersLoading}
                isOnline={isOnline}
                isGuest={isGuest}
                onAdvanceStatus={handleAdvanceStatus}
                onAddWalkinOrder={handleAddWalkinOrder}
                onResetOrders={handleResetOrders}
                onDeleteOrder={handleDeleteOrder}
                onTapSound={tapFeedback}
                onNotify={notify}
              />
            )}

            {activeTab === 'qr' && (
              <QrTab
                shop={shop}
                onOpenCustomerPreview={() => {
                  setPreviewFromOwner(true);
                  setCustomerSlug(shop.slug);
                }}
                onTapSound={tapFeedback}
                onNotify={notify}
              />
            )}

            {activeTab === 'printers' && (
              <PrintersTab
                shop={shop}
                onSavePrinters={handleSavePrinters}
                onTapSound={tapFeedback}
              />
            )}

            {activeTab === 'pricing' && (
              <PricingStatsTab
                shop={shop}
                orders={orders}
                onSavePricing={handleSavePricing}
                onTapSound={tapFeedback}
              />
            )}

            {activeTab === 'settings' && (
              <SettingsTab
                shop={shop}
                prefs={prefs}
                isGuest={isGuest}
                userEmail={fbUser?.email || null}
                onSaveShopProfile={handleSaveShopProfile}
                onUpdatePrefs={handleUpdatePrefs}
                onLinkGoogle={handleGoogleLogin}
                onSignOut={handleSignOut}
                onClearLocal={handleClearLocal}
                onTapSound={tapFeedback}
                onNotify={notify}
              />
            )}
          </main>
        </div>
      </div>

      {/* Floating Bottom Liquid Glass Bar (Mobile & Tablet) with Elevated Center Orders Button */}
      <nav
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 px-3 pb-safe pointer-events-none no-print"
        aria-label="التنقل الرئيسي"
      >
        <div className="pointer-events-auto max-w-md mx-auto rounded-[26px] sm:rounded-[28px] bg-[#071528]/94 backdrop-blur-xl border border-white/15 shadow-[0_18px_46px_-12px_rgba(0,0,0,0.9)] px-1.5 sm:px-2 py-1.5 grid grid-cols-5 items-center relative">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            const isCenterOrders = item.key === 'orders';

            if (isCenterOrders) {
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    tapFeedback();
                    setActiveTab('orders');
                  }}
                  aria-label="الطلبات"
                  className="relative min-w-0 flex flex-col items-center justify-center -mt-5 sm:-mt-6 cursor-pointer"
                >
                  <div
                    className={`relative h-12 w-12 sm:h-14 sm:w-14 rounded-full flex items-center justify-center border-2 transition-transform duration-150 active:scale-95 ${
                      active
                        ? 'bg-gradient-to-br from-sky-300 via-sky-400 to-teal-400 text-[#04101D] border-white/80 shadow-[0_10px_28px_rgba(56,189,248,0.65)] scale-105'
                        : 'bg-gradient-to-br from-sky-400 to-teal-400 text-[#04101D] border-white/50 shadow-[0_8px_22px_rgba(45,212,191,0.45)]'
                    }`}
                  >
                    <Icon className="h-5 w-5 sm:h-6 sm:w-6" />
                    {openOrdersCount > 0 && (
                      <span className="absolute -top-1 -left-1 h-5 min-w-[20px] px-1 rounded-full bg-rose-500 text-white border border-white/80 text-[10px] font-extrabold tabular-nums flex items-center justify-center shadow-lg">
                        {openOrdersCount}
                      </span>
                    )}
                  </div>
                  <span
                    className={`text-[10px] mt-1 font-bold truncate max-w-full ${
                      active ? 'text-sky-200' : 'text-slate-300'
                    }`}
                  >
                    {item.label}
                  </span>
                </button>
              );
            }

            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  tapFeedback();
                  setActiveTab(item.key);
                }}
                className={`relative min-w-0 flex flex-col items-center justify-center py-2 px-0.5 rounded-2xl min-h-[48px] transition-colors cursor-pointer ${
                  active ? 'text-sky-300' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="h-5 w-5 shrink-0" />
                <span className={`text-[10px] mt-1 whitespace-nowrap truncate max-w-full ${active ? 'font-bold' : 'font-medium'}`}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
