export function assignedWorkerIds(booking = {}) {
  const ids = [...(Array.isArray(booking.workerIds) ? booking.workerIds : []),
    ...(Array.isArray(booking.items) ? booking.items.map(item => item?.workerId) : []), booking.staffId];
  return [...new Set(ids.filter(id => typeof id === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(id) && !['none', 'any'].includes(id)))];
}

export function assignmentRevision(booking = {}) {
  return Number.isSafeInteger(Number(booking.orderRevision)) && Number(booking.orderRevision) >= 0
    ? Number(booking.orderRevision) : 0;
}

export function currentWorkerNotificationStatus(booking = {}, staffId) {
  const revision = assignmentRevision(booking);
  const accepted = booking.workerAssignmentAcceptances?.[staffId];
  if (accepted?.assignmentRevision === revision && accepted.acceptedAt) return 'ACCEPTED';
  const status = booking.workerNotificationStatus?.[staffId];
  return status?.assignmentRevision === revision ? status.status : 'UNSENT';
}

export function createWorkerAssignmentAcceptance({ db, FieldValue, HttpsError, requireLiveStaff, requireRole, linkedStaffId, requireBranchAccess, rateLimit = async () => {} }) {
  const fail = (code, message) => { throw new HttpsError(code, message); };
  return async request => {
    await requireLiveStaff(request);
    requireRole(request, ['worker']);
    const staffId = await linkedStaffId(request);
    await rateLimit(request, 'accept_worker_assignment', 120, 15 * 60 * 1000, request.auth.uid);
    const bookingId = String(request.data?.bookingId || '');
    if (!staffId || !/^[A-Za-z0-9_-]{1,120}$/.test(bookingId)) fail('invalid-argument', 'طلب الإسناد غير صحيح');
    const ref = db.doc(`bookings/${bookingId}`);
    return db.runTransaction(async tx => {
      const [snapshot, profile] = await Promise.all([tx.get(ref), tx.get(db.doc(`staff/${staffId}`))]);
      if (!snapshot.exists) fail('not-found', 'الطلب غير موجود');
      const booking = snapshot.data();
      requireBranchAccess(request, booking.branchId);
      if (!profile.exists || profile.data()?.active === false || profile.data()?.userUid !== request.auth.uid || !profile.data()?.branchIds?.includes(booking.branchId)) fail('permission-denied', 'حساب العامل غير مخول لهذا الفرع');
      if (!assignedWorkerIds(booking).includes(staffId)) fail('permission-denied', 'الطلب غير مسند إلى حسابك');
      if (['cancelled', 'rejected', 'refunded'].includes(booking.status) || ['VOIDED', 'REFUNDED'].includes(booking.orderState)) {
        fail('failed-precondition', 'لا يمكن قبول إسناد منتهي أو ملغي');
      }
      const revision = assignmentRevision(booking);
      const existing = booking.workerAssignmentAcceptances?.[staffId];
      if (existing?.assignmentRevision === revision && existing.acceptedAt) return { ok: true, accepted: true, idempotent: true, assignmentRevision: revision };
      const now = FieldValue.serverTimestamp();
      tx.update(ref, {
        [`workerAssignmentAcceptances.${staffId}`]: { acceptedByUid: request.auth.uid, assignmentRevision: revision, acceptedAt: now },
        [`workerNotificationStatus.${staffId}`]: { status: 'ACCEPTED', assignmentRevision: revision, ...(booking.workerNotificationStatus?.[staffId]?.sourceRevision?{sourceRevision:booking.workerNotificationStatus[staffId].sourceRevision}:{}), acceptedAt: now }
      });
      return { ok: true, accepted: true, idempotent: false, assignmentRevision: revision };
    });
  };
}
