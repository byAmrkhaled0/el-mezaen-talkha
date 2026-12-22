/** Presentation-only classification. Financial authorization remains server-side. */
export function getPosShiftDisplayState(result = {}, { branchId, today, role, uid } = {}) {
  const drawer = result.state || {};
  const shift = result.shift || {};
  if (drawer.pendingHandoverId) return { kind: 'handover', shift };
  if (drawer.status !== 'OPEN' || shift.status !== 'OPEN') return { kind: 'missing', shift };
  if (!shift.id || drawer.openShiftId !== shift.id || shift.branchId !== branchId) return { kind: 'inconsistent', shift };
  if (!shift.businessDate || shift.businessDate !== today) return { kind: 'previous-day', shift };
  if (role === 'cashier' && shift.cashierUid !== uid) return { kind: 'other-cashier', shift };
  return { kind: 'current-day', shift };
}
