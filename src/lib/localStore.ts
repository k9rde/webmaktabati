import {
  AppPreferences,
  DEFAULT_PREFERENCES,
  OrderStatus,
  PrintOrder,
  Shop,
} from '../types';

const PREFS_KEY = 'maktabati_prefs_v1';
const GUEST_SHOP_KEY = 'maktabati_guest_shop_v1';
const GUEST_ORDERS_KEY = 'maktabati_guest_orders_v1';
const AUTH_MODE_KEY = 'maktabati_auth_mode_v1';
const CUSTOMER_LAST_ORDER_PREFIX = 'maktabati_last_order_';
const IDB_NAME = 'maktabati_files_db';
const IDB_STORE = 'order_files';

function openFilesDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveLocalFileBlob(key: string, file: Blob): Promise<void> {
  try {
    const db = await openFilesDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(file, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch (err) {
    console.warn('IndexedDB save failed:', err);
  }
}

export async function getLocalFileBlob(key: string): Promise<Blob | null> {
  try {
    const db = await openFilesDb();
    const blob = await new Promise<Blob | null>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => resolve((req.result as Blob) || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return blob;
  } catch (err) {
    console.warn('IndexedDB read failed:', err);
    return null;
  }
}

export async function clearAllLocalFileBlobs(): Promise<void> {
  try {
    const db = await openFilesDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore
  }
}

export function loadPreferences(): AppPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    return { ...DEFAULT_PREFERENCES, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function savePreferences(prefs: AppPreferences): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore quota errors
  }
}

export function loadAuthMode(): 'signed_out' | 'guest' | 'firebase' {
  try {
    const raw = localStorage.getItem(AUTH_MODE_KEY);
    if (raw === 'guest' || raw === 'firebase') return raw;
    return 'signed_out';
  } catch {
    return 'signed_out';
  }
}

export function saveAuthMode(mode: 'signed_out' | 'guest' | 'firebase'): void {
  try {
    localStorage.setItem(AUTH_MODE_KEY, mode);
  } catch {
    // ignore
  }
}

export function loadGuestShop(): Shop | null {
  try {
    const raw = localStorage.getItem(GUEST_SHOP_KEY);
    return raw ? (JSON.parse(raw) as Shop) : null;
  } catch {
    return null;
  }
}

export function saveGuestShop(shop: Shop | null): void {
  try {
    if (!shop) localStorage.removeItem(GUEST_SHOP_KEY);
    else localStorage.setItem(GUEST_SHOP_KEY, JSON.stringify(shop));
  } catch {
    // ignore
  }
}

export function loadGuestOrders(): PrintOrder[] {
  try {
    const raw = localStorage.getItem(GUEST_ORDERS_KEY);
    return raw ? (JSON.parse(raw) as PrintOrder[]) : [];
  } catch {
    return [];
  }
}

export function saveGuestOrders(orders: PrintOrder[]): void {
  try {
    localStorage.setItem(GUEST_ORDERS_KEY, JSON.stringify(orders));
  } catch {
    // ignore
  }
}

export function addGuestOrder(
  orderData: Omit<PrintOrder, 'orderNumber' | 'status' | 'createdAt' | 'updatedAt' | 'expiresAt'>
): { order: PrintOrder; shop: Shop | null } {
  const shop = loadGuestShop();
  const seq = shop ? shop.nextOrderSeq : 1;
  const now = new Date();
  const expires = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

  const order: PrintOrder = {
    ...orderData,
    orderNumber: seq,
    status: 'received',
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    expiresAt: expires.toISOString(),
  };

  const orders = [order, ...loadGuestOrders()];
  saveGuestOrders(orders);

  let updatedShop: Shop | null = null;
  if (shop) {
    updatedShop = { ...shop, nextOrderSeq: seq + 1, updatedAt: now.toISOString() };
    saveGuestShop(updatedShop);
  }
  return { order, shop: updatedShop };
}

export function updateGuestOrderStatus(orderId: string, status: OrderStatus): PrintOrder[] {
  const now = new Date().toISOString();
  const orders = loadGuestOrders().map((o) =>
    o.id === orderId ? { ...o, status, updatedAt: now } : o
  );
  saveGuestOrders(orders);
  return orders;
}

export function deleteGuestOrder(orderId: string): PrintOrder[] {
  const orders = loadGuestOrders().filter((o) => o.id !== orderId);
  saveGuestOrders(orders);
  return orders;
}

export function resetGuestOrdersAndSequence(): { orders: PrintOrder[]; shop: Shop | null } {
  saveGuestOrders([]);
  clearAllLocalFileBlobs().catch(() => {});
  const shop = loadGuestShop();
  if (shop) {
    const updated = { ...shop, nextOrderSeq: 1, updatedAt: new Date().toISOString() };
    saveGuestShop(updated);
    return { orders: [], shop: updated };
  }
  return { orders: [], shop: null };
}

export function saveCustomerLastOrder(slug: string, trackingId: string, orderNumber: number): void {
  try {
    localStorage.setItem(
      `${CUSTOMER_LAST_ORDER_PREFIX}${slug}`,
      JSON.stringify({ trackingId, orderNumber, savedAt: new Date().toISOString() })
    );
  } catch {
    // ignore
  }
}

export function loadCustomerLastOrder(
  slug: string
): { trackingId: string; orderNumber: number; savedAt: string } | null {
  try {
    const raw = localStorage.getItem(`${CUSTOMER_LAST_ORDER_PREFIX}${slug}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function clearCustomerLastOrder(slug: string): void {
  try {
    localStorage.removeItem(`${CUSTOMER_LAST_ORDER_PREFIX}${slug}`);
  } catch {
    // ignore
  }
}

export function clearAllLocalData(): void {
  try {
    localStorage.removeItem(GUEST_SHOP_KEY);
    localStorage.removeItem(GUEST_ORDERS_KEY);
    localStorage.removeItem(AUTH_MODE_KEY);
    clearAllLocalFileBlobs().catch(() => {});
  } catch {
    // ignore
  }
}
