const mounted = new WeakSet();

export function mountDashboardScope(root = document) {
  const summary = root.querySelector('#revenue .dashboard-financial-summary');
  if (!summary || mounted.has(root)) return;
  mounted.add(root);

  const status = root.createElement('p');
  status.className = 'dashboard-scope-prompt';
  status.setAttribute('role', 'status');
  status.textContent = 'جارٍ تحميل الملخص المالي والتشغيلي…';
  summary.before(status);

  const label = root.createElement('p');
  label.dataset.summaryScope = '';
  summary.querySelector('.panel-head').append(label);

  root.addEventListener('change', event => {
    if (!['headerBranchFilter', 'dashboardBranchFilter'].includes(event.target.id)) return;
    summary.hidden = true;
    status.hidden = false;
    status.textContent = 'جارٍ تحديث الملخص حسب الفرع المختار…';
  });
  root.addEventListener('mz:dashboard-error', () => {
    summary.hidden = true;
    status.hidden = false;
    status.textContent = 'تعذر تحميل الملخص المالي. راجع الاتصال ثم أعد فتح القسم.';
  });
  root.addEventListener('mz:dashboard-ready', event => {
    const branch = event.detail.branchId;
    if (branch !== root.querySelector('#dashboardBranchFilter').value) return;
    label.textContent = branch === 'all' ? 'طلخا والمشاية' : branch === 'talkha' ? 'طلخا فقط' : 'المشاية فقط';
    summary.hidden = false;
    status.hidden = true;
  });
}
