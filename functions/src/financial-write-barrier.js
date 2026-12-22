const DEFAULT_CONTROL_PATH = 'systemControls/financialWriteBarrier';
const BARRIER_OPERATION_COLLECTION = 'financialBarrierOperations';

// Includes source records and control data whose mutation can change a charge,
// balance, payout, cash position, stock quantity, booking payment or audit trail.
const PROTECTED_COLLECTIONS = new Set([
  'appointmentLocks',
  'attendancePolicies',
  'attendanceDays',
  'bookings',
  'bookingGuards',
  'branches',
  'cashHandovers',
  'cashMovements',
  'cashShiftState',
  'cashShifts',
  'couponUsage',
  'coupons',
  'customers',
  'dailyClosings',
  'drinks',
  'expenses',
  'inventoryItems',
  'offers',
  'packages',
  'payrollPayments',
  'posOrderGuards',
  'refundGuards',
  'revenueLedger',
  'serviceTargets',
  'services',
  'settings',
  'staff',
  'stockMovements',
  'walletTransactions',
  'voidGuards',
  'workerMonthlyTotals',
  'workerLeaves',
  'workerRequests',
  'workerServiceSessions',
]);

const WRITE_METHODS = new Set(['create', 'set', 'update', 'delete']);
const READ_METHODS = new Set(['get', 'getAll']);
const installations = new WeakMap();

export const FINANCIAL_WRITE_COLLECTIONS = Object.freeze([...PROTECTED_COLLECTIONS]);

export function financialWritePath(referenceOrPath) {
  const path = typeof referenceOrPath === 'string'
    ? referenceOrPath
    : referenceOrPath?.path;
  if (typeof path !== 'string' || !path) return false;
  // This is an internal catalog cache revision, not financial source data.
  if (path === 'settings/catalogRevision') return false;
  return PROTECTED_COLLECTIONS.has(path.split('/')[0]);
}

function gateState(snapshot, errorFactory) {
  if (!snapshot?.exists) {
    throw errorFactory
      ? errorFactory('unavailable', 'Financial write barrier state is missing.')
      : Object.assign(new Error('FINANCIAL_WRITE_BARRIER_STATE_MISSING'), { code: 'unavailable' });
  }
  const value = snapshot.data()?.state;
  if (value === 'OPEN' || value === 'PAUSED') return value;
  throw errorFactory
    ? errorFactory('unavailable', 'Financial write barrier state is invalid.')
    : Object.assign(new Error('FINANCIAL_WRITE_BARRIER_CONFIGURATION_INVALID'), { code: 'unavailable' });
}

function assertOpen(snapshot, errorFactory) {
  if (gateState(snapshot, errorFactory) === 'PAUSED') {
    throw errorFactory
      ? errorFactory('unavailable', 'Financial writes are temporarily paused.')
      : Object.assign(new Error('FINANCIAL_WRITES_PAUSED'), { code: 'unavailable' });
  }
}

function operationError(code, message, errorFactory) {
  return errorFactory
    ? errorFactory(code, message)
    : Object.assign(new Error(message), { code });
}

function readActiveOperationCount(snapshot, errorFactory) {
  const value = snapshot.data()?.activeOperationCount;
  if (!Number.isSafeInteger(value) || value < 0) {
    throw errorFactory
      ? errorFactory('unavailable', 'Financial barrier operation count is invalid.')
      : operationError('unavailable', 'Financial barrier operation count is invalid.');
  }
  return value;
}

function invoke(method, receiver, args) {
  return Reflect.apply(method, receiver, args);
}

function installTransactionGuard(db, installation) {
  const original = db.runTransaction.bind(db);
  installation.originalRunTransaction = original;

  db.runTransaction = (callback, options) => {
    if (typeof callback !== 'function') throw new TypeError('FIRESTORE_TRANSACTION_CALLBACK_REQUIRED');
    const execute = () => original(async nativeTransaction => {
      const operations = [];
      let writeAttempted = false;
      let proxy;
      proxy = new Proxy(nativeTransaction, {
        get(target, property) {
          const member = Reflect.get(target, property, target);
          if (WRITE_METHODS.has(String(property)) && typeof member === 'function') {
            return (...args) => {
              writeAttempted = true;
              operations.push({ method: String(property), args });
              return proxy;
            };
          }
          if (READ_METHODS.has(String(property)) && typeof member === 'function') {
            return (...args) => {
              if (writeAttempted) throw new Error('FIRESTORE_TRANSACTION_READ_AFTER_WRITE');
              return invoke(member, target, args);
            };
          }
          return typeof member === 'function' ? member.bind(target) : member;
        },
      });

      const result = await callback(proxy);
      if (operations.some(operation => financialWritePath(operation.args[0]))) {
        const snapshot = await nativeTransaction.get(installation.controlRef);
        assertOpen(snapshot, installation.errorFactory);
      }
      for (const operation of operations) {
        invoke(nativeTransaction[operation.method], nativeTransaction, operation.args);
      }
      return result;
    }, options);
    return execute();
  };
}

function installBatchGuard(db, installation) {
  const originalBatch = db.batch.bind(db);
  db.batch = (...batchArgs) => {
    const nativeBatch = originalBatch(...batchArgs);
    const operations = [];
    let committed = false;
    let proxy;
    proxy = new Proxy(nativeBatch, {
      get(target, property) {
        const member = Reflect.get(target, property, target);
        if (WRITE_METHODS.has(String(property)) && typeof member === 'function') {
          return (...args) => {
            if (committed) throw new Error('FIRESTORE_BATCH_ALREADY_COMMITTED');
            invoke(member, target, args); // Keep SDK validation at staging time.
            operations.push({ method: String(property), args });
            return proxy;
          };
        }
        if (property === 'commit' && typeof member === 'function') {
          return (...args) => {
            if (committed) throw new Error('FIRESTORE_BATCH_ALREADY_COMMITTED');
            committed = true;
            if (!operations.some(operation => financialWritePath(operation.args[0]))) {
              return invoke(member, target, args);
            }
            const apply = transaction => {
              for (const operation of operations) {
                invoke(transaction[operation.method], transaction, operation.args);
              }
            };
            return db.runTransaction(apply);
          };
        }
        return typeof member === 'function' ? member.bind(target) : member;
      },
    });
    return proxy;
  };
}

/**
 * Install once on the shared Admin Firestore instance. Transactions defer
 * their writes until their callback has completed its reads. If any staged
 * write targets a protected path, the gate is read in that same Firestore
 * transaction before writes are submitted. A concurrent gate change causes
 * Firestore's normal transaction retry to reevaluate the gate.
 *
 * Direct DocumentReference writes to protected collections use
 * runFinancialWrite below. The candidate's identified direct-write handlers
 * are routed through that helper; Admin SDK batch commits are intercepted here.
 * The gate document must be initialized to OPEN before bridge deployment.
 * Missing or invalid state fails closed; OPEN preserves ordinary behavior.
 */
export function installFinancialWriteBarrier(db, { controlPath = DEFAULT_CONTROL_PATH, errorFactory } = {}) {
  if (!db || typeof db.runTransaction !== 'function' || typeof db.batch !== 'function' || typeof db.doc !== 'function') {
    throw new TypeError('FINANCIAL_WRITE_BARRIER_REQUIRES_FIRESTORE');
  }
  const existing = installations.get(db);
  if (existing) return existing.publicInfo;

  const installation = {
    controlPath,
    controlRef: db.doc(controlPath),
    errorFactory,
    originalRunTransaction: null,
  };
  installations.set(db, installation);
  installTransactionGuard(db, installation);
  installBatchGuard(db, installation);
  installation.publicInfo = Object.freeze({
    controlPath,
    protectedCollections: FINANCIAL_WRITE_COLLECTIONS,
  });
  return installation.publicInfo;
}

/** Atomically guard a legacy direct Admin SDK write to a protected path. */
export function runFinancialWrite(db, reference, mutate) {
  if (!financialWritePath(reference)) throw new TypeError('FINANCIAL_WRITE_PATH_REQUIRED');
  if (typeof mutate !== 'function') throw new TypeError('FINANCIAL_WRITE_MUTATOR_REQUIRED');
  if (!installations.has(db)) throw new Error('FINANCIAL_WRITE_BARRIER_NOT_INSTALLED');
  return db.runTransaction(transaction => mutate(transaction, reference));
}

/**
 * Initialize only an absent control document. Existing state is never opened
 * or overwritten implicitly. Run this explicitly before deploying bridge code.
 */
export async function initializeFinancialWriteBarrier(db) {
  const installation = installations.get(db);
  if (!installation) throw new Error('FINANCIAL_WRITE_BARRIER_NOT_INSTALLED');
  return db.runTransaction(async transaction => {
    const current = await transaction.get(installation.controlRef);
    if (!current.exists) {
      const leases = await transaction.get(db.collection(BARRIER_OPERATION_COLLECTION).limit(1));
      if (!leases.empty) throw operationError('unavailable', 'Financial barrier state is missing while operation leases exist.');
      transaction.create(installation.controlRef, {
        state: 'OPEN',
        activeOperationCount: 0,
        initializedAt: new Date(),
      });
      return { initialized: true, state: 'OPEN', activeOperationCount: 0 };
    }
    const state = current.data()?.state;
    if (state !== 'OPEN' && state !== 'PAUSED') {
      throw operationError('unavailable', 'Financial barrier state is invalid.');
    }
    const count = current.data()?.activeOperationCount;
    if (count === undefined && state === 'OPEN') {
      const leases = await transaction.get(db.collection(BARRIER_OPERATION_COLLECTION).limit(1));
      if (!leases.empty) throw operationError('unavailable', 'Financial barrier has uncounted operation leases.');
      // Legacy OPEN documents predate operation leases. Initialize only when
      // no lease record exists, within the same transaction.
      transaction.update(installation.controlRef, { activeOperationCount: 0 });
      return { initialized: false, state, activeOperationCount: 0 };
    }
    return { initialized: false, state, activeOperationCount: readActiveOperationCount(current, installation.errorFactory) };
  });
}

/**
 * Acquire a short lease around an external Auth side effect. The counter and
 * gate share a transaction document, so pause-vs-acquire serializes on the
 * barrier state. A lease intentionally has no TTL: an uncertain remote result
 * must stop maintenance until an owner reconciles it.
 */
export async function acquireFinancialBarrierOperation(db, { operationId, operation, actorHash, subjectHash }) {
  const installation = installations.get(db);
  if (!installation) throw new Error('FINANCIAL_WRITE_BARRIER_NOT_INSTALLED');
  if (typeof operationId !== 'string' || !/^[a-f0-9]{32,64}$/.test(operationId)) {
    throw new TypeError('FINANCIAL_BARRIER_OPERATION_ID_INVALID');
  }
  if (typeof operation !== 'string' || !/^[a-zA-Z0-9._-]{1,80}$/.test(operation)) {
    throw new TypeError('FINANCIAL_BARRIER_OPERATION_NAME_INVALID');
  }
  const controlRef = installation.controlRef;
  const operationRef = db.doc(`${BARRIER_OPERATION_COLLECTION}/${operationId}`);
  return db.runTransaction(async transaction => {
    const [control, existing] = await Promise.all([
      transaction.get(controlRef),
      transaction.get(operationRef),
    ]);
    assertOpen(control, installation.errorFactory);
    const currentCount = control.data()?.activeOperationCount;
    let count;
    if (currentCount === undefined) {
      const leases = await transaction.get(db.collection(BARRIER_OPERATION_COLLECTION).limit(1));
      if (!leases.empty) throw operationError('unavailable', 'Financial barrier has uncounted operation leases.', installation.errorFactory);
      count = 0;
    } else {
      count = readActiveOperationCount(control, installation.errorFactory);
    }
    if (existing.exists) {
      const prior = existing.data() || {};
      if (prior.state !== 'IN_DOUBT' || prior.operation !== operation
          || prior.actorHash !== actorHash || prior.subjectHash !== subjectHash) {
        throw operationError('already-exists', 'Financial barrier operation already exists.', installation.errorFactory);
      }
      transaction.update(operationRef, {
        state: 'ACTIVE',
        attemptCount: Number.isSafeInteger(prior.attemptCount) ? prior.attemptCount + 1 : 2,
        resumedAt: new Date(),
      });
      return { operationId, activeOperationCount: count, resumed: true };
    }
    const startedAt = new Date();
    transaction.create(operationRef, {
      state: 'ACTIVE', operation, actorHash, subjectHash, startedAt, attemptCount: 1,
    });
    transaction.set(controlRef, { activeOperationCount: count + 1 }, { merge: true });
    return { operationId, activeOperationCount: count + 1 };
  });
}

/** Read one operation lease for deterministic recovery of an ambiguous delete. */
export async function getFinancialBarrierOperation(db, operationId) {
  const installation = installations.get(db);
  if (!installation) throw new Error('FINANCIAL_WRITE_BARRIER_NOT_INSTALLED');
  const snapshot = await db.doc(`${BARRIER_OPERATION_COLLECTION}/${operationId}`).get();
  return snapshot.exists ? { id: snapshot.id, ...snapshot.data() } : null;
}

/** Mark that both the external Auth action and Firestore batch completed. */
export async function markFinancialBarrierOperationCommitted(db, operationId) {
  const installation = installations.get(db);
  if (!installation) throw new Error('FINANCIAL_WRITE_BARRIER_NOT_INSTALLED');
  const ref = db.doc(`${BARRIER_OPERATION_COLLECTION}/${operationId}`);
  return db.runTransaction(async transaction => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists) throw operationError('failed-precondition', 'Financial barrier operation lease is missing.');
    transaction.update(ref, { state: 'COMMITTED', committedAt: new Date() });
    return true;
  });
}

/** Retain the lease and counter when an external outcome is uncertain. */
export async function markFinancialBarrierOperationInDoubt(db, operationId, reasonCode = 'REMOTE_RESULT_UNCERTAIN') {
  const installation = installations.get(db);
  if (!installation) throw new Error('FINANCIAL_WRITE_BARRIER_NOT_INSTALLED');
  const ref = db.doc(`${BARRIER_OPERATION_COLLECTION}/${operationId}`);
  return db.runTransaction(async transaction => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists) return false;
    transaction.update(ref, { state: 'IN_DOUBT', reasonCode, updatedAt: new Date() });
    return true;
  });
}

/**
 * Release a completed lease. IN_DOUBT leases require explicit reconciliation
 * evidence; ordinary application cleanup can never silently clear them.
 */
export async function releaseFinancialBarrierOperation(db, operationId, { reconciled = false } = {}) {
  const installation = installations.get(db);
  if (!installation) throw new Error('FINANCIAL_WRITE_BARRIER_NOT_INSTALLED');
  const controlRef = installation.controlRef;
  const operationRef = db.doc(`${BARRIER_OPERATION_COLLECTION}/${operationId}`);
  return db.runTransaction(async transaction => {
    const [control, operation] = await Promise.all([
      transaction.get(controlRef),
      transaction.get(operationRef),
    ]);
    if (!operation.exists) return false;
    if (operation.data()?.state === 'IN_DOUBT' && reconciled !== true) {
      throw operationError('failed-precondition', 'Financial barrier operation requires reconciliation.');
    }
    const count = readActiveOperationCount(control, installation.errorFactory);
    if (count < 1) throw operationError('unavailable', 'Financial barrier operation counter underflow.');
    transaction.delete(operationRef);
    transaction.update(controlRef, { activeOperationCount: count - 1 });
    return true;
  });
}

/** The only supported close path: fails while any external side effect is live or unresolved. */
export async function pauseFinancialWrites(db) {
  const installation = installations.get(db);
  if (!installation) throw new Error('FINANCIAL_WRITE_BARRIER_NOT_INSTALLED');
  return db.runTransaction(async transaction => {
    const control = await transaction.get(installation.controlRef);
    if (!control.exists) throw operationError('unavailable', 'Financial barrier state is missing.');
    const state = control.data()?.state;
    if (state !== 'OPEN' && state !== 'PAUSED') throw operationError('unavailable', 'Financial barrier state is invalid.');
    const count = control.data()?.activeOperationCount;
    let active;
    if (count === undefined && state === 'OPEN') {
      const leases = await transaction.get(db.collection(BARRIER_OPERATION_COLLECTION).limit(1));
      if (!leases.empty) throw operationError('failed-precondition', 'Financial barrier has uncounted operation leases.', installation.errorFactory);
      active = 0;
    } else {
      active = readActiveOperationCount(control, installation.errorFactory);
    }
    if (active !== 0) throw operationError('failed-precondition', 'Financial barrier has active or unresolved operations.');
    if (state === 'PAUSED') return { state, activeOperationCount: 0, alreadyPaused: true };
    transaction.update(installation.controlRef, { state: 'PAUSED', activeOperationCount: 0, pausedAt: new Date() });
    return { state: 'PAUSED', activeOperationCount: 0, alreadyPaused: false };
  });
}

/** Reopen only after every operation lease has been resolved. */
export async function resumeFinancialWrites(db) {
  const installation = installations.get(db);
  if (!installation) throw new Error('FINANCIAL_WRITE_BARRIER_NOT_INSTALLED');
  return db.runTransaction(async transaction => {
    const control = await transaction.get(installation.controlRef);
    if (!control.exists) throw operationError('unavailable', 'Financial barrier state is missing.');
    const count = readActiveOperationCount(control, installation.errorFactory);
    if (count !== 0) throw operationError('failed-precondition', 'Financial barrier has active or unresolved operations.');
    const state = control.data()?.state;
    if (state !== 'OPEN' && state !== 'PAUSED') throw operationError('unavailable', 'Financial barrier state is invalid.');
    if (state === 'OPEN') return { state: 'OPEN', activeOperationCount: 0, alreadyOpen: true };
    transaction.update(installation.controlRef, { state: 'OPEN', activeOperationCount: 0, resumedAt: new Date() });
    return { state: 'OPEN', activeOperationCount: 0, alreadyOpen: false };
  });
}
