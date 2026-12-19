/**
 * Cloud Function (Scheduled) for automatic 7-day cleanup of uploaded print files.
 * Deploy separately via Firebase CLI (`firebase deploy --only functions`).
 */
const { onSchedule } = require('firebase-functions/v2/scheduler');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore, Timestamp } = require('firebase-admin/firestore');
const { getStorage } = require('firebase-admin/storage');

initializeApp();

exports.cleanupExpiredPrintFiles = onSchedule('every 24 hours', async () => {
  const db = getFirestore('ai-studio-3d065831-cda1-4a80-9337-e5de826ef229');
  const bucket = getStorage().bucket();
  const now = Timestamp.now();

  const expiredSnap = await db
    .collectionGroup('orders')
    .where('expiresAt', '<=', now)
    .limit(200)
    .get();

  let deletedCount = 0;
  for (const docSnap of expiredSnap.docs) {
    const data = docSnap.data();
    if (data.storagePath) {
      try {
        await bucket.file(data.storagePath).delete({ ignoreNotFound: true });
        deletedCount++;
      } catch (err) {
        console.error('Failed to delete expired file:', data.storagePath, err);
      }
    }
    await docSnap.ref.update({
      fileUrl: '',
      storagePath: '',
      fileExpired: true,
    });
  }

  console.log(`Cleaned up ${deletedCount} expired print files.`);
});
