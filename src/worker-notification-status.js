export function workerNotificationState(booking = {}, staffId) {
  const revision = Number.isSafeInteger(Number(booking.orderRevision)) && Number(booking.orderRevision) >= 0 ? Number(booking.orderRevision) : 0;
  const accepted = booking.workerAssignmentAcceptances?.[staffId];
  if (accepted?.assignmentRevision === revision && accepted.acceptedAt) return 'ACCEPTED';
  const state = booking.workerNotificationStatus?.[staffId];
  return state?.assignmentRevision === revision ? state.status : 'UNSENT';
}

export function assignedWorkers(booking = {}) {
  return [...new Set([...(booking.workerIds || []), ...(booking.items || []).map(item => item?.workerId), booking.staffId]
    .filter(id => typeof id === 'string' && id && !['none', 'any'].includes(id)))];
}

const labels = {
  UNSENT: '\u0644\u0645 \u064a\u064f\u0631\u0633\u0644 \u062a\u0646\u0628\u064a\u0647 \u0644\u0644\u0639\u0627\u0645\u0644\u061b \u0625\u0631\u0633\u0627\u0644 \u0627\u0644\u0622\u0646',
  FAILED: '\u0641\u0634\u0644 \u0625\u0631\u0633\u0627\u0644 \u0627\u0644\u062a\u0646\u0628\u064a\u0647\u061b \u0623\u0639\u062f \u0627\u0644\u0645\u062d\u0627\u0648\u0644\u0629',
  PENDING_DELIVERY: '\u0623\u064f\u0631\u0633\u0644 \u0644\u062e\u062f\u0645\u0629 FCM\u061b \u0627\u0633\u062a\u0644\u0627\u0645 \u0627\u0644\u062c\u0647\u0627\u0632 \u063a\u064a\u0631 \u0645\u0624\u0643\u062f',
  ACKNOWLEDGED: '\u0627\u0644\u0639\u0627\u0645\u0644 \u0641\u062a\u062d \u0627\u0644\u0625\u0634\u0639\u0627\u0631 \u0648\u0623\u062b\u0628\u062a \u0627\u0644\u0627\u0633\u062a\u0644\u0627\u0645',
  ACCEPTED: '\u0627\u0644\u0639\u0627\u0645\u0644 \u0642\u0628\u0644 \u0627\u0644\u0625\u0633\u0646\u0627\u062f',
  NOT_APPLICABLE: '\u0644\u0627 \u064a\u0646\u0637\u0628\u0642'
};

const bellIcon = '<svg class="worker-notification-bell" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/></svg>';

export function renderWorkerNotificationIndicators(booking, { canNotify = false, escape = value => String(value ?? '') } = {}) {
  const workers = assignedWorkers(booking);
  if (!workers.length) return `<span class="worker-notification-indicators" role="group" aria-label="\u0644\u0627 \u064a\u0648\u062c\u062f \u0639\u0627\u0645\u0644 \u0645\u0639\u064a\u0646"><span class="worker-notification-state is-na" role="status" aria-label="\u0644\u0627 \u064a\u0646\u0637\u0628\u0642 \u0625\u0631\u0633\u0627\u0644 \u0625\u0634\u0639\u0627\u0631" title="\u0644\u0627 \u064a\u0646\u0637\u0628\u0642 \u0625\u0631\u0633\u0627\u0644 \u0625\u0634\u0639\u0627\u0631">${bellIcon}</span></span>`;
  const indicators = workers.map(staffId => {
    const state = workerNotificationState(booking, staffId);
    const interactive = canNotify && ['UNSENT', 'FAILED'].includes(state);
    const worker = (booking.items || []).find(item => item?.workerId === staffId);
    const label = labels[state] || labels.NOT_APPLICABLE;
    const name = worker?.workerNameAr || (booking.staffId === staffId ? booking.staffNameAr : '') || staffId;
    const attrs = `class="worker-notification-state is-${state.toLowerCase()}" data-notification-state="${escape(state)}" aria-label="${escape(`${label}: ${name}`)}" title="${escape(`${label}: ${name}`)}"`;
    if (interactive) return `<button type="button" ${attrs} data-notify-worker="${escape(staffId)}" data-notify-branch="${escape(booking.branchId)}" data-notify-booking="${escape(booking.id)}">${bellIcon}</button>`;
    return `<span ${attrs} role="status">${bellIcon}</span>`;
  }).join('');
  return `<span class="worker-notification-indicators" role="group" aria-label="\u062d\u0627\u0644\u0629 \u0625\u0634\u0639\u0627\u0631\u0627\u062a \u0627\u0644\u0639\u0627\u0645\u0644\u064a\u0646">${indicators}</span>`;
}
