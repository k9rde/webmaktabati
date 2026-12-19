import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import {
  CHUNK_RAW_BYTES,
  CHUNK_STORAGE_PREFIX,
  ColorMode,
  FileCategory,
  MAX_FILE_CHUNKS,
  MAX_UPLOAD_BYTES,
  OrderStatus,
  OrderTracking,
  PrintOrder,
  Shop,
  ShopPricing,
  ShopPrinters,
} from '../types';
import { db, handleFirestoreError, OperationType, storage } from './firebase';
import { generateSafeId } from './pricing';

function tsToIso(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (typeof val === 'string') return val;
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof (val as { toDate?: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

function normalizeShop(data: Record<string, unknown>, fallbackSlug: string): Shop {
  return {
    slug: String(data.slug || fallbackSlug),
    ownerId: String(data.ownerId || ''),
    name: String(data.name || ''),
    phone: String(data.phone || ''),
    location: String(data.location || ''),
    logoUrl: String(data.logoUrl || ''),
    workingHours: String(data.workingHours || ''),
    isOpen: Boolean(data.isOpen ?? true),
    currency: String(data.currency || 'د.ع'),
    nextOrderSeq: Number(data.nextOrderSeq || 1),
    pricing: data.pricing as ShopPricing,
    printers: data.printers as ShopPrinters,
    createdAt: tsToIso(data.createdAt),
    updatedAt: tsToIso(data.updatedAt),
  };
}

function normalizeOrder(data: Record<string, unknown>, fallbackId: string): PrintOrder {
  return {
    id: String(data.id || fallbackId),
    shopSlug: String(data.shopSlug || ''),
    ownerId: String(data.ownerId || ''),
    trackingId: String(data.trackingId || ''),
    orderNumber: Number(data.orderNumber || 1),
    source: (data.source === 'walkin' ? 'walkin' : 'customer'),
    studentName: String(data.studentName || ''),
    studentPhone: String(data.studentPhone || ''),
    fileName: String(data.fileName || ''),
    fileType: (data.fileType as FileCategory) || 'other',
    fileSize: Number(data.fileSize || 0),
    fileUrl: String(data.fileUrl || ''),
    storagePath: String(data.storagePath || ''),
    pagesCount: Number(data.pagesCount || 1),
    pageRange: String(data.pageRange || 'الكل'),
    copies: Number(data.copies || 1),
    colorMode: data.colorMode === 'color' ? 'color' : 'bw',
    duplex: Boolean(data.duplex),
    binding: Boolean(data.binding),
    notes: String(data.notes || ''),
    totalPrice: Number(data.totalPrice || 0),
    status: (data.status as OrderStatus) || 'received',
    createdAt: tsToIso(data.createdAt),
    updatedAt: tsToIso(data.updatedAt),
    expiresAt: tsToIso(data.expiresAt),
  };
}

function normalizeTracking(data: Record<string, unknown>, fallbackId: string): OrderTracking {
  return {
    trackingId: String(data.trackingId || fallbackId),
    orderId: String(data.orderId || ''),
    shopSlug: String(data.shopSlug || ''),
    ownerId: String(data.ownerId || ''),
    orderNumber: Number(data.orderNumber || 1),
    status: (data.status as OrderStatus) || 'received',
    totalPrice: Number(data.totalPrice || 0),
    pagesCount: Number(data.pagesCount || 1),
    copies: Number(data.copies || 1),
    colorMode: data.colorMode === 'color' ? 'color' : 'bw',
    duplex: Boolean(data.duplex),
    binding: Boolean(data.binding),
    createdAt: tsToIso(data.createdAt),
    updatedAt: tsToIso(data.updatedAt),
  };
}

export async function fetchPublicShopBySlug(slug: string): Promise<Shop | null> {
  const path = `shops/${slug}`;
  try {
    const snap = await getDoc(doc(db, 'shops', slug));
    if (!snap.exists()) return null;
    return normalizeShop(snap.data() as Record<string, unknown>, slug);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export function subscribePublicShop(
  slug: string,
  onData: (shop: Shop | null) => void,
  onError?: (err: unknown) => void
): () => void {
  const refDoc = doc(db, 'shops', slug);
  return onSnapshot(
    refDoc,
    (snap) => {
      if (!snap.exists()) onData(null);
      else onData(normalizeShop(snap.data() as Record<string, unknown>, slug));
    },
    (err) => {
      console.error('Shop subscription error:', err);
      onError?.(err);
    }
  );
}

export async function fetchOwnerShop(uid: string): Promise<Shop | null> {
  try {
    const profileSnap = await getDoc(doc(db, 'users', uid));
    if (profileSnap.exists()) {
      const slug = String(profileSnap.data()?.shopSlug || '');
      if (slug) {
        const shopSnap = await getDoc(doc(db, 'shops', slug));
        if (shopSnap.exists() && shopSnap.data()?.ownerId === uid) {
          return normalizeShop(shopSnap.data() as Record<string, unknown>, slug);
        }
      }
    }
    const q = query(collection(db, 'shops'), where('ownerId', '==', uid), limit(1));
    const snaps = await getDocs(q);
    if (snaps.empty) return null;
    const d = snaps.docs[0];
    return normalizeShop(d.data() as Record<string, unknown>, d.id);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'shops');
  }
}

export async function createShopInFirestore(
  shop: Omit<Shop, 'createdAt' | 'updatedAt' | 'nextOrderSeq'>,
  displayName = ''
): Promise<Shop> {
  const shopRef = doc(db, 'shops', shop.slug);
  const existing = await getDoc(shopRef);
  if (existing.exists()) {
    throw new Error('SLUG_TAKEN');
  }

  const batch = writeBatch(db);
  batch.set(shopRef, {
    slug: shop.slug.slice(0, 48),
    ownerId: shop.ownerId,
    name: shop.name.trim().slice(0, 80),
    phone: shop.phone.trim().slice(0, 30),
    location: shop.location.trim().slice(0, 120),
    logoUrl: shop.logoUrl.trim().slice(0, 60000),
    workingHours: shop.workingHours.trim().slice(0, 120),
    isOpen: Boolean(shop.isOpen),
    currency: (shop.currency || 'د.ع').slice(0, 16),
    nextOrderSeq: 1,
    pricing: {
      bwSingle: Number(shop.pricing.bwSingle),
      bwDouble: Number(shop.pricing.bwDouble),
      colorSingle: Number(shop.pricing.colorSingle),
      colorDouble: Number(shop.pricing.colorDouble),
      bindingFee: Number(shop.pricing.bindingFee),
    },
    printers: {
      bwName: shop.printers.bwName.slice(0, 100),
      bwNote: shop.printers.bwNote.slice(0, 200),
      colorName: shop.printers.colorName.slice(0, 100),
      colorNote: shop.printers.colorNote.slice(0, 200),
    },
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'users', shop.ownerId), {
    uid: shop.ownerId,
    shopSlug: shop.slug.slice(0, 48),
    displayName: displayName.slice(0, 80),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    const now = new Date().toISOString();
    return {
      ...shop,
      nextOrderSeq: 1,
      createdAt: now,
      updatedAt: now,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `shops/${shop.slug}`);
  }
}

export async function updateShopInFirestore(
  slug: string,
  updates: Partial<
    Pick<
      Shop,
      | 'name'
      | 'phone'
      | 'location'
      | 'logoUrl'
      | 'workingHours'
      | 'isOpen'
      | 'currency'
      | 'pricing'
      | 'printers'
      | 'nextOrderSeq'
    >
  >
): Promise<void> {
  const path = `shops/${slug}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (updates.name !== undefined) payload.name = updates.name.trim().slice(0, 80);
  if (updates.phone !== undefined) payload.phone = updates.phone.trim().slice(0, 30);
  if (updates.location !== undefined) payload.location = updates.location.trim().slice(0, 120);
  if (updates.logoUrl !== undefined) payload.logoUrl = updates.logoUrl.trim().slice(0, 60000);
  if (updates.workingHours !== undefined) payload.workingHours = updates.workingHours.trim().slice(0, 120);
  if (updates.isOpen !== undefined) payload.isOpen = Boolean(updates.isOpen);
  if (updates.currency !== undefined) payload.currency = (updates.currency || 'د.ع').trim().slice(0, 16);
  if (updates.nextOrderSeq !== undefined) payload.nextOrderSeq = Math.max(1, Math.floor(Number(updates.nextOrderSeq)));

  if (updates.pricing) {
    payload.pricing = {
      bwSingle: Math.max(0, Number(updates.pricing.bwSingle)),
      bwDouble: Math.max(0, Number(updates.pricing.bwDouble)),
      colorSingle: Math.max(0, Number(updates.pricing.colorSingle)),
      colorDouble: Math.max(0, Number(updates.pricing.colorDouble)),
      bindingFee: Math.max(0, Number(updates.pricing.bindingFee)),
    };
  }

  if (updates.printers) {
    payload.printers = {
      bwName: updates.printers.bwName.trim().slice(0, 100),
      bwNote: updates.printers.bwNote.trim().slice(0, 200),
      colorName: updates.printers.colorName.trim().slice(0, 100),
      colorNote: updates.printers.colorNote.trim().slice(0, 200),
    };
  }

  try {
    await updateDoc(doc(db, 'shops', slug), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export function subscribeShopOrders(
  slug: string,
  ownerUid: string,
  onData: (orders: PrintOrder[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const path = `shops/${slug}/orders`;
  const q = query(collection(db, path), where('ownerId', '==', ownerUid), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => normalizeOrder(d.data() as Record<string, unknown>, d.id))
        .sort((a, b) => b.orderNumber - a.orderNumber);
      onData(list);
    },
    (err) => {
      console.error('Orders snapshot error:', err);
      onError?.(err);
    }
  );
}

export function uploadOrderFileToStorage(
  slug: string,
  orderId: string,
  file: File,
  onProgress?: (percent: number) => void
): Promise<{ fileUrl: string; storagePath: string }> {
  return new Promise((resolve, reject) => {
    const safeName = file.name.replace(/[^\w.\-\u0600-\u06FF]/g, '_').slice(0, 140) || 'document';
    const storagePath = `shops/${slug}/orders/${orderId}/${safeName}`;
    const storageRef = ref(storage, storagePath);
    const task = uploadBytesResumable(storageRef, file, {
      contentType: file.type || 'application/octet-stream',
      customMetadata: {
        shopSlug: slug,
        orderId,
        expiresInDays: '7',
      },
    });

    let settled = false;
    let hasProgress = false;
    const stallTimer = setTimeout(() => {
      if (!settled && !hasProgress) {
        settled = true;
        task.cancel();
        reject(new Error('STORAGE_UNAVAILABLE'));
      }
    }, 5000);

    const finish = (cb: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(stallTimer);
      cb();
    };

    task.on(
      'state_changed',
      (snapshot) => {
        if (snapshot.bytesTransferred > 0) hasProgress = true;
        const pct = snapshot.totalBytes
          ? Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100)
          : 0;
        onProgress?.(pct);
      },
      (err) => finish(() => reject(err)),
      async () => {
        try {
          const url = await getDownloadURL(task.snapshot.ref);
          finish(() => resolve({ fileUrl: url, storagePath }));
        } catch (err) {
          finish(() => reject(err));
        }
      }
    );
  });
}

export function isChunkedStoragePath(storagePath?: string): boolean {
  return Boolean(storagePath && storagePath.startsWith(CHUNK_STORAGE_PREFIX));
}

function uint8ToBase64(bytes: Uint8Array): string {
  const step = 8192;
  let binary = '';
  for (let i = 0; i < bytes.length; i += step) {
    const slice = bytes.subarray(i, Math.min(i + step, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function base64ToUint8(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function uploadOrderFileToFirestoreChunks(
  slug: string,
  orderId: string,
  ownerId: string,
  file: File,
  onProgress?: (percent: number) => void
): Promise<{ fileUrl: string; storagePath: string }> {
  if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
    throw new Error('FILE_TOO_LARGE');
  }

  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const totalChunks = Math.ceil(bytes.length / CHUNK_RAW_BYTES);
  if (totalChunks < 1 || totalChunks > MAX_FILE_CHUNKS) {
    throw new Error('FILE_TOO_LARGE');
  }

  const safeFileName = file.name.trim().slice(0, 180) || 'document';
  const safeContentType = (file.type || 'application/octet-stream').slice(0, 120);

  for (let i = 0; i < totalChunks; i++) {
    const start = i * CHUNK_RAW_BYTES;
    const end = Math.min(start + CHUNK_RAW_BYTES, bytes.length);
    const data = uint8ToBase64(bytes.subarray(start, end));

    await setDoc(doc(db, 'shops', slug, 'orders', orderId, 'fileChunks', String(i)), {
      orderId,
      shopSlug: slug,
      ownerId,
      index: i,
      totalChunks,
      fileName: safeFileName,
      contentType: safeContentType,
      data,
      createdAt: serverTimestamp(),
    });

    onProgress?.(Math.min(98, Math.round(((i + 1) / totalChunks) * 98)));
  }

  onProgress?.(100);
  return {
    fileUrl: '',
    storagePath: `${CHUNK_STORAGE_PREFIX}${totalChunks}:${safeContentType}`.slice(0, 300),
  };
}

export async function downloadOrderFileFromFirestoreChunks(
  slug: string,
  orderId: string,
  ownerUid: string,
  fallbackFileName: string,
  storagePath: string
): Promise<{ blob: Blob; fileName: string; contentType: string }> {
  const path = `shops/${slug}/orders/${orderId}/fileChunks`;
  try {
    const q = query(collection(db, path), where('ownerId', '==', ownerUid), limit(MAX_FILE_CHUNKS + 2));
    const snap = await getDocs(q);
    if (snap.empty) {
      throw new Error('FILE_NOT_FOUND');
    }

    const chunks = snap.docs
      .map((d) => d.data() as { index: number; totalChunks: number; fileName?: string; contentType?: string; data: string })
      .sort((a, b) => a.index - b.index);

    const expected = chunks[0].totalChunks || chunks.length;
    if (chunks.length < expected) {
      throw new Error('FILE_INCOMPLETE');
    }

    const parts = chunks.map((c) => base64ToUint8(c.data));
    const mimeFromMeta = storagePath.startsWith(CHUNK_STORAGE_PREFIX)
      ? storagePath.slice(CHUNK_STORAGE_PREFIX.length).split(':').slice(1).join(':')
      : '';
    const contentType = chunks[0].contentType || mimeFromMeta || 'application/octet-stream';
    const fileName = chunks[0].fileName || fallbackFileName || 'document';
    const blob = new Blob(parts, { type: contentType });
    return { blob, fileName, contentType };
  } catch (err) {
    if (err instanceof Error && (err.message === 'FILE_NOT_FOUND' || err.message === 'FILE_INCOMPLETE')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export interface SubmitOrderInput {
  shopSlug: string;
  orderId?: string;
  source: 'customer' | 'walkin';
  studentName: string;
  studentPhone: string;
  fileName: string;
  fileType: FileCategory;
  fileSize: number;
  fileUrl: string;
  storagePath: string;
  pagesCount: number;
  pageRange: string;
  copies: number;
  colorMode: ColorMode;
  duplex: boolean;
  binding: boolean;
  notes: string;
  totalPrice: number;
}

export async function submitOrderTransaction(
  input: SubmitOrderInput
): Promise<{ orderNumber: number; orderId: string; trackingId: string }> {
  const orderId = input.orderId || generateSafeId('ord');
  const trackingId = generateSafeId('trk');
  const shopRef = doc(db, 'shops', input.shopSlug);
  const orderRef = doc(db, 'shops', input.shopSlug, 'orders', orderId);
  const trackingRef = doc(db, 'shops', input.shopSlug, 'orderTracking', trackingId);
  const expiresAt = Timestamp.fromMillis(Date.now() + 7 * 24 * 60 * 60 * 1000);

  try {
    const orderNumber = await runTransaction(db, async (tx) => {
      const shopSnap = await tx.get(shopRef);
      if (!shopSnap.exists()) {
        throw new Error('SHOP_NOT_FOUND');
      }
      const shopData = shopSnap.data();
      if (input.source === 'customer' && !shopData.isOpen) {
        throw new Error('SHOP_CLOSED');
      }
      const currentSeq = Number(shopData.nextOrderSeq || 1);
      const ownerId = String(shopData.ownerId);

      tx.update(shopRef, { nextOrderSeq: currentSeq + 1 });

      tx.set(orderRef, {
        id: orderId,
        shopSlug: input.shopSlug,
        ownerId,
        trackingId,
        orderNumber: currentSeq,
        source: input.source,
        studentName: input.studentName.trim().slice(0, 80) || 'طالب',
        studentPhone: input.studentPhone.trim().slice(0, 30),
        fileName: input.fileName.trim().slice(0, 180) || 'مستند',
        fileType: input.fileType,
        fileSize: Math.max(0, Math.min(52428800, Math.floor(input.fileSize))),
        fileUrl: input.fileUrl.slice(0, 1000),
        storagePath: input.storagePath.slice(0, 300),
        pagesCount: Math.max(1, Math.min(5000, Math.floor(input.pagesCount))),
        pageRange: (input.pageRange || 'الكل').slice(0, 60),
        copies: Math.max(1, Math.min(500, Math.floor(input.copies))),
        colorMode: input.colorMode,
        duplex: Boolean(input.duplex),
        binding: Boolean(input.binding),
        notes: input.notes.trim().slice(0, 500),
        totalPrice: Math.max(0, Number(input.totalPrice)),
        status: 'received',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        expiresAt,
      });

      tx.set(trackingRef, {
        trackingId,
        orderId,
        shopSlug: input.shopSlug,
        ownerId,
        orderNumber: currentSeq,
        status: 'received',
        totalPrice: Math.max(0, Number(input.totalPrice)),
        pagesCount: Math.max(1, Math.min(5000, Math.floor(input.pagesCount))),
        copies: Math.max(1, Math.min(500, Math.floor(input.copies))),
        colorMode: input.colorMode,
        duplex: Boolean(input.duplex),
        binding: Boolean(input.binding),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      return currentSeq;
    });

    return { orderNumber, orderId, trackingId };
  } catch (err) {
    if (err instanceof Error && (err.message === 'SHOP_NOT_FOUND' || err.message === 'SHOP_CLOSED')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `shops/${input.shopSlug}/orders/${orderId}`);
  }
}

export async function updateOrderStatusInFirestore(
  slug: string,
  orderId: string,
  trackingId: string,
  status: OrderStatus
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'shops', slug, 'orders', orderId), {
    status,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'shops', slug, 'orderTracking', trackingId), {
    status,
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `shops/${slug}/orders/${orderId}`);
  }
}

async function deleteOrderChunks(slug: string, orderId: string, ownerUid: string): Promise<void> {
  try {
    const chunksQ = query(
      collection(db, 'shops', slug, 'orders', orderId, 'fileChunks'),
      where('ownerId', '==', ownerUid),
      limit(MAX_FILE_CHUNKS + 5)
    );
    const snap = await getDocs(chunksQ);
    if (snap.empty) return;
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  } catch (err) {
    console.warn('Could not delete fileChunks:', orderId, err);
  }
}

export async function deleteSingleOrderInFirestore(
  slug: string,
  orderId: string,
  trackingId: string,
  ownerUid?: string
): Promise<void> {
  if (ownerUid) {
    await deleteOrderChunks(slug, orderId, ownerUid);
  }
  const batch = writeBatch(db);
  batch.delete(doc(db, 'shops', slug, 'orders', orderId));
  if (trackingId) {
    batch.delete(doc(db, 'shops', slug, 'orderTracking', trackingId));
  }
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `shops/${slug}/orders/${orderId}`);
  }
}

export async function resetAllOrdersInFirestore(slug: string, ownerUid: string): Promise<void> {
  try {
    const ordersQ = query(
      collection(db, 'shops', slug, 'orders'),
      where('ownerId', '==', ownerUid),
      limit(400)
    );
    const trackingQ = query(
      collection(db, 'shops', slug, 'orderTracking'),
      where('ownerId', '==', ownerUid),
      limit(400)
    );
    const [ordersSnap, trackingSnap] = await Promise.all([
      getDocs(ordersQ),
      getDocs(trackingQ),
    ]);

    // Delete chunked file data for any orders stored in Firestore chunks
    await Promise.all(
      ordersSnap.docs
        .filter((d) => isChunkedStoragePath(String(d.data().storagePath || '')))
        .map((d) => deleteOrderChunks(slug, d.id, ownerUid))
    );

    const batch = writeBatch(db);
    ordersSnap.docs.forEach((d) => batch.delete(d.ref));
    trackingSnap.docs.forEach((d) => batch.delete(d.ref));
    batch.update(doc(db, 'shops', slug), {
      nextOrderSeq: 1,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `shops/${slug}/orders`);
  }
}

export function subscribeOrderTracking(
  slug: string,
  trackingId: string,
  onData: (tracking: OrderTracking | null) => void,
  onError?: (err: unknown) => void
): () => void {
  const refDoc = doc(db, 'shops', slug, 'orderTracking', trackingId);
  return onSnapshot(
    refDoc,
    (snap) => {
      if (!snap.exists()) onData(null);
      else onData(normalizeTracking(snap.data() as Record<string, unknown>, trackingId));
    },
    (err) => {
      console.error('Tracking snapshot error:', err);
      onError?.(err);
    }
  );
}

export async function migrateGuestShopToFirestore(
  uid: string,
  displayName: string,
  guestShop: Shop,
  guestOrders: PrintOrder[]
): Promise<Shop> {
  let targetSlug = guestShop.slug;
  const existingSnap = await getDoc(doc(db, 'shops', targetSlug));
  if (existingSnap.exists() && existingSnap.data()?.ownerId !== uid) {
    targetSlug = `${guestShop.slug.slice(0, 40)}-${Math.random().toString(36).slice(2, 6)}`;
  }

  let createdShop: Shop;
  if (existingSnap.exists() && existingSnap.data()?.ownerId === uid) {
    createdShop = normalizeShop(existingSnap.data() as Record<string, unknown>, targetSlug);
  } else {
    createdShop = await createShopInFirestore(
      {
        ...guestShop,
        slug: targetSlug,
        ownerId: uid,
      },
      displayName
    );
  }

  // Migrate up to 25 recent local orders sequentially to preserve numbering
  const sorted = [...guestOrders].sort((a, b) => a.orderNumber - b.orderNumber).slice(-25);
  for (const o of sorted) {
    try {
      await submitOrderTransaction({
        shopSlug: createdShop.slug,
        source: o.source,
        studentName: o.studentName,
        studentPhone: o.studentPhone,
        fileName: o.fileName,
        fileType: o.fileType,
        fileSize: o.fileSize,
        fileUrl: o.fileUrl,
        storagePath: o.storagePath,
        pagesCount: o.pagesCount,
        pageRange: o.pageRange,
        copies: o.copies,
        colorMode: o.colorMode,
        duplex: o.duplex,
        binding: o.binding,
        notes: o.notes,
        totalPrice: o.totalPrice,
      });
    } catch {
      // Skip individual failed migration item so others succeed
    }
  }

  return (await fetchOwnerShop(uid)) || createdShop;
}

export async function checkSlugAvailability(slug: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'shops', slug));
    return !snap.exists();
  } catch {
    return true;
  }
}

export async function ensureUserProfile(uid: string, shopSlug: string, displayName: string): Promise<void> {
  try {
    await setDoc(
      doc(db, 'users', uid),
      {
        uid,
        shopSlug: shopSlug.slice(0, 48),
        displayName: displayName.slice(0, 80),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    console.warn('Could not update user profile:', err);
  }
}
