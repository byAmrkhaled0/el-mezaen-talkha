import { randomBytes } from 'node:crypto';

const ROLES = ['admin', 'manager', 'cashier', 'media'];
const LOCK_MS = 45_000;
const RATE_LIMIT = 5;
const RATE_WINDOW_MS = 15 * 60 * 1000;
const sameList = (a, b) => Array.isArray(a) && Array.isArray(b)
  && JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
function trustedAuditBranchFields(role, account) {
  if (role === 'admin' || !Array.isArray(account?.branchIds)) return {};
  const raw = account.branchIds;
  const branches = [...new Set(raw.filter(branch => branch === 'talkha' || branch === 'mashaya'))].sort();
  if (branches.length !== raw.length) return {};
  if (branches.length === 1) return { branchId: branches[0] };
  if (branches.length > 1) return { branchIds: branches };
  return {};
}
async function passwordChangeStage(stage, operation) {
  try { return await operation(); }
  catch (error) {
    if (process.env.FUNCTIONS_EMULATOR === 'true') {
      const safeCode = typeof error?.code === 'string' && /^[a-zA-Z0-9._-]{1,80}$/.test(error.code) ? error.code : 'unknown';
      const safeType = typeof error?.constructor?.name === 'string' && /^[a-zA-Z0-9_$]{1,80}$/.test(error.constructor.name)
        ? error.constructor.name : typeof error;
      console.error('[staff-password-change diagnostic]', { stage, errorCode: safeCode, errorType: safeType });
    }
    throw error;
  }
}

export function isStrongStaffPassword(value) {
  return typeof value === 'string' && value.length >= 12 && value.length <= 128
    && /[a-z]/.test(value) && /[A-Z]/.test(value) && /\d/.test(value) && /[^A-Za-z0-9]/.test(value);
}

export function createStaffPasswordChangeHandler({
  db, auth, FieldValue, HttpsError, requireRole, isRecentAuthentication, rateLimit,
  requireAppCheck = false, now = Date.now, newAttemptId = () => randomBytes(16).toString('hex'),
}) {
  const fail = (code, message) => { throw new HttpsError(code, message); };

  async function identity(request) {
    const role = requireRole(request, ROLES, { allowTemporaryPassword: true });
    const uid = request.auth?.uid;
    if (!uid) fail('unauthenticated', 'سجّل الدخول أولًا');
    const authTime = Number(request.auth.token.auth_time);
    if (request.auth.token.firebase?.sign_in_provider !== 'password' || !isRecentAuthentication(authTime)) {
      fail('unauthenticated', 'أعد تسجيل الدخول بكلمة المرور للتحقق من العملية');
    }
    let live;
    try { live = await auth.getUser(uid); }
    catch { fail('permission-denied', 'الحساب غير متاح'); }
    const userRef = db.doc(`users/${uid}`);
    const snapshot = await userRef.get();
    const account = snapshot.data();
    if (!snapshot.exists || !account || account.active !== true || account.role !== role
      || live.disabled || live.customClaims?.role !== role || account.accessOperation || account.roleChangePending) {
      fail('permission-denied', 'الحساب غير متاح');
    }
    if (role !== 'admin' && (!sameList(account.branchIds, live.customClaims?.branchIds)
      || !sameList(account.permissions, live.customClaims?.permissions)
      || !sameList(account.branchIds, request.auth.token.branchIds)
      || !sameList(account.permissions, request.auth.token.permissions))) {
      fail('permission-denied', 'بيانات صلاحيات الحساب غير متطابقة');
    }
    return { uid, role, authTime, userRef, account, live };
  }

  function assertLive(id, live, account, checkRevocation = true) {
    if (!account || account.active !== true || account.role !== id.role || account.accessOperation
      || account.roleChangePending || live.disabled || live.customClaims?.role !== id.role
      || (checkRevocation && live.tokensValidAfterTime && id.authTime * 1000 < Date.parse(live.tokensValidAfterTime))) {
      fail('permission-denied', 'الحساب أو الجلسة غير متاحين');
    }
    if (id.role !== 'admin' && (!sameList(account.branchIds, live.customClaims?.branchIds)
      || !sameList(account.permissions, live.customClaims?.permissions))) {
      fail('permission-denied', 'تغيّرت صلاحيات الحساب؛ سجّل الدخول مجددًا');
    }
  }

  async function finishConfirmed(id, attemptId) {
    const live = await passwordChangeStage('auth-verify-before-finalization', () => auth.getUser(id.uid));
    const profile = await id.userRef.get();
    const account = profile.data();
    assertLive(id, live, account, false);
    if (!profile.exists || account.passwordChangeOperation?.attemptId !== attemptId
      || !account.passwordChangeCompletedAt) fail('aborted', 'تعذر التحقق من حالة تغيير كلمة المرور');

    // Pending is set before Firestore is finalized. Any interruption remains fail-closed.
    await passwordChangeStage('custom-claims-set-pending', () => auth.setCustomUserClaims(id.uid, {
      ...(live.customClaims || {}), mustChangePassword: false, passwordChangePending: true,
    }));
    await passwordChangeStage('firestore-password-state-finalization', () => db.runTransaction(async transaction => {
      const current = await transaction.get(id.userRef);
      const data = current.data();
      if (!current.exists || data?.active !== true || data?.role !== id.role
        || data?.passwordChangeOperation?.attemptId !== attemptId || !data?.passwordChangeCompletedAt) {
        throw new HttpsError('aborted', 'تغيّرت حالة الحساب أثناء العملية');
      }
      transaction.update(id.userRef, {
        mustChangePassword: false,
        temporaryPasswordEnforcementVersion: FieldValue.delete(),
        passwordChangePending: FieldValue.delete(),
        passwordChangeOperation: FieldValue.delete(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      transaction.set(db.collection('activityLogs').doc(`password_changed_${attemptId}`), {
        ...trustedAuditBranchFields(id.role, data), actorUid: id.uid, actorRole: id.role, action: 'password-change-completed',
        entityType: 'user', entityId: id.uid, createdAt: FieldValue.serverTimestamp(),
      });
    }));

    const latest = await passwordChangeStage('auth-verify-after-finalization', () => auth.getUser(id.uid));
    const finalProfile = await id.userRef.get();
    assertLive(id, latest, finalProfile.data(), false);
    if (finalProfile.data()?.passwordChangeOperation || finalProfile.data()?.passwordChangePending === true
      || finalProfile.data()?.mustChangePassword === true) {
      fail('failed-precondition', 'لم تكتمل مزامنة حالة كلمة المرور؛ أعد المحاولة');
    }
    const { passwordChangePending: _pending, ...claims } = latest.customClaims || {};
    await passwordChangeStage('custom-claims-final-sync', () => auth.setCustomUserClaims(id.uid, { ...claims, mustChangePassword: false }));
    return { ok: true, mustChangePasswordCleared: true, signInAgain: true };
  }

  async function recover(id, account, live) {
    if (!account.passwordChangeCompletedAt) fail('failed-precondition', 'لا يوجد تأكيد خادمي لاكتمال تغيير كلمة المرور');
    assertLive(id, live, account);
    const op = account.passwordChangeOperation;
    if (op) {
      if (now() - Number(op.startedAtMs || 0) < LOCK_MS) {
        fail('resource-exhausted', 'عملية تغيير كلمة المرور ما زالت قيد التنفيذ؛ حاول بعد قليل');
      }
      const attemptId = newAttemptId();
      await passwordChangeStage('firestore-recovery-operation-lock', () => db.runTransaction(async transaction => {
        const current = await transaction.get(id.userRef);
        const data = current.data();
        if (!current.exists || data?.passwordChangeOperation?.attemptId !== op.attemptId
          || !data?.passwordChangeCompletedAt || data?.active !== true || data?.role !== id.role) {
          throw new HttpsError('aborted', 'تغيّرت حالة استرداد كلمة المرور');
        }
        transaction.update(id.userRef, { passwordChangeOperation: {
          attemptId, stage: op.stage, startedAtMs: now(), updatedAt: FieldValue.serverTimestamp(),
        } });
      }));
      const result = await finishConfirmed(id, attemptId);
      return { ...result, recovered: true };
    }

    if (account.passwordChangePending !== true && live.customClaims?.passwordChangePending !== true) {
      fail('failed-precondition', 'حالة استرداد كلمة المرور غير متطابقة');
    }
    // If Firestore cleanup was committed but the final Auth claim update failed,
    // the Auth pending claim is itself the fail-closed recovery latch.
    await passwordChangeStage('firestore-recovery-state-finalization', () => db.runTransaction(async transaction => {
      const current = await transaction.get(id.userRef);
      const data = current.data();
      if (!current.exists || data?.active !== true || data?.role !== id.role || !data?.passwordChangeCompletedAt) {
        throw new HttpsError('permission-denied', 'حالة استرداد كلمة المرور غير صالحة');
      }
      transaction.update(id.userRef, {
        mustChangePassword: false,
        temporaryPasswordEnforcementVersion: FieldValue.delete(),
        passwordChangePending: FieldValue.delete(),
        updatedAt: FieldValue.serverTimestamp(),
      });
    }));
    const latest = await passwordChangeStage('auth-verify-recovery', () => auth.getUser(id.uid));
    const { passwordChangePending: _pending, ...claims } = latest.customClaims || {};
    await passwordChangeStage('custom-claims-recovery-sync', () => auth.setCustomUserClaims(id.uid, { ...claims, mustChangePassword: false }));
    return { ok: true, mustChangePasswordCleared: true, signInAgain: true, recovered: true };
  }

  return async function recordPasswordChange(request) {
    if (requireAppCheck && !request.app) fail('unauthenticated', 'تعذر التحقق من التطبيق');
    const id = await identity(request);
    await rateLimit(request, 'staff-password-change', RATE_LIMIT, RATE_WINDOW_MS);
    const { account, live } = id;
    const operation = Boolean(account.passwordChangeOperation);
    const pending = account.passwordChangePending === true || live.customClaims?.passwordChangePending === true;
    const profileFlag = account.mustChangePassword === true;
    const authFlag = live.customClaims?.mustChangePassword === true;
    const tokenFlag = request.auth.token.mustChangePassword === true;
    const applicable = account.temporaryPasswordEnforcementVersion === 1 || (profileFlag && authFlag);

    if (pending && account.passwordChangeCompletedAt) return recover(id, account, live);
    if (!applicable && !operation && !pending && !profileFlag && !authFlag && !tokenFlag) {
      if (request.data?.newPassword !== undefined) fail('failed-precondition', 'الحساب لا يتطلب تغيير كلمة مرور مؤقتة');
      const auditRef = db.collection('activityLogs').doc();
      await auditRef.create({ ...trustedAuditBranchFields(id.role, account), actorUid: id.uid, actorRole: id.role, action: 'password-change-client-confirmed',
        entityType: 'user', entityId: id.uid, createdAt: FieldValue.serverTimestamp() });
      return { ok: true, audited: true };
    }
    if (!applicable && !operation && !pending) fail('failed-precondition', 'حالة كلمة المرور غير متطابقة؛ تواصل مع الإدارة');
    if (profileFlag !== authFlag && !operation && !pending) fail('permission-denied', 'حالة تغيير كلمة المرور غير متطابقة');
    if (!pending && !operation && !tokenFlag) fail('permission-denied', 'سجّل الدخول مجددًا لبدء تغيير كلمة المرور المؤقتة');
    assertLive(id, live, account);
    if (!isStrongStaffPassword(request.data?.newPassword)) {
      fail('invalid-argument', 'كلمة المرور تتطلب 12 حرفًا على الأقل، مع حرف صغير وكبير ورقم ورمز');
    }

    const attemptId = newAttemptId();
    let authAlreadyUpdated = false;
    await db.runTransaction(async transaction => {
      const snapshot = await transaction.get(id.userRef);
      const data = snapshot.data();
      const lock = data?.passwordChangeOperation;
      if (!snapshot.exists || data?.active !== true || data?.role !== id.role || data?.accessOperation || data?.roleChangePending) {
        throw new HttpsError('permission-denied', 'الحساب غير متاح');
      }
      if (id.role !== 'admin' && (!sameList(data.branchIds, id.live.customClaims?.branchIds)
        || !sameList(data.permissions, id.live.customClaims?.permissions))) {
        throw new HttpsError('permission-denied', 'تغيّرت صلاحيات الحساب؛ سجّل الدخول مجددًا');
      }
      if (lock && now() - Number(lock.startedAtMs || 0) < LOCK_MS) {
        throw new HttpsError('resource-exhausted', 'عملية تغيير كلمة المرور ما زالت قيد التنفيذ؛ حاول بعد قليل');
      }
      const recoverableProof = Boolean(data.passwordChangeCompletedAt && lock?.attemptId
        && ['auth-updated', 'profile-cleared'].includes(lock.stage));
      const stillRequiresChange = data.mustChangePassword === true
        && id.live.customClaims?.mustChangePassword === true;
      if (!stillRequiresChange && !recoverableProof) {
        throw new HttpsError('failed-precondition', 'تم إكمال تغيير كلمة المرور أو لم تعد الحالة مؤهلة؛ سجّل الدخول مجددًا');
      }
      authAlreadyUpdated = recoverableProof;
      transaction.update(id.userRef, { passwordChangeOperation: {
        attemptId, stage: authAlreadyUpdated ? 'auth-updated' : 'auth-updating',
        startedAtMs: now(), updatedAt: FieldValue.serverTimestamp(),
      } });
    });

    try {
      if (!authAlreadyUpdated) {
        // Target UID always comes from the verified callable identity, never request.data.
        await passwordChangeStage('auth-password-update', () => auth.updateUser(id.uid, { password: request.data.newPassword }));
        await passwordChangeStage('auth-session-revocation', () => auth.revokeRefreshTokens(id.uid));
        await passwordChangeStage('firestore-completion-proof', () => db.runTransaction(async transaction => {
          const snapshot = await transaction.get(id.userRef);
          const data = snapshot.data();
          if (!snapshot.exists || data?.active !== true || data?.role !== id.role
            || data?.passwordChangeOperation?.attemptId !== attemptId) {
            throw new HttpsError('aborted', 'تغيّرت حالة الحساب أثناء العملية');
          }
          transaction.update(id.userRef, {
            passwordChangeCompletedAt: FieldValue.serverTimestamp(),
            passwordChangeOperation: { attemptId, stage: 'auth-updated', startedAtMs: now(), updatedAt: FieldValue.serverTimestamp() },
          });
        }));
      }
      return await finishConfirmed(id, attemptId, true);
    } catch (error) {
      if (error instanceof HttpsError) throw error;
      // Do not expose or log request data, password values, or Auth request bodies.
      throw new HttpsError('unavailable', 'تعذر إكمال تغيير كلمة المرور؛ سجّل الدخول بكلمة المرور الحالية ثم أعد المحاولة');
    }
  };
}
