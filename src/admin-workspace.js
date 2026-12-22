// Unified, presentation-only workspaces over the existing section renderers.
// Route ids remain canonical so deep links, history, operations, and permissions stay intact.
export const UNIFIED_WORKSPACES = Object.freeze([
  { id: 'dashboard', label: 'الرئيسية', iconSection: 'dashboard', defaultSection: 'dashboard', sections: [['dashboard', 'نظرة عامة']] },
  { id: 'transactions', label: 'المعاملات', iconSection: 'pos', defaultSection: 'pos', sections: [['pos', 'نقطة البيع']] },
  { id: 'bookings', label: 'الحجوزات', iconSection: 'bookings', defaultSection: 'bookings', sections: [['bookings', 'قائمة الحجوزات'], ['calendar', 'التقويم']], actions: [['todayBookings', 'حجوزات اليوم', 'bookings']] },
  { id: 'customers', label: 'العملاء', iconSection: 'customers', defaultSection: 'customers', sections: [['customers', 'العملاء وسجل الزيارات'], ['rewards', 'المحافظ والولاء']] },
  { id: 'team', label: 'إدارة الفريق', iconSection: 'staff', defaultSection: 'staff', sections: [['staff', 'الموظفون'], ['attendance', 'الحضور'], ['attendanceManagement', 'سجل الحضور'], ['myAttendance', 'حضوري'], ['tasks', 'المهام'], ['targets', 'التارجت'], ['cashierGoals', 'أهداف الخدمات'], ['customerRequests', 'طلبات العملاء'], ['teamAvailability', 'التوفر'], ['branchOperations', 'تشغيل الفرع'], ['worker', 'حساب العامل']] },
  { id: 'financial', label: 'الإدارة المالية', iconSection: 'cash', defaultSection: 'cash', sections: [['cash', 'النقد والورديات'], ['expenses', 'المصروفات'], ['dailyClosing', 'الإغلاق اليومي']] },
  { id: 'payroll', label: 'الرواتب', iconSection: 'payroll', defaultSection: 'payroll', sections: [['payroll', 'الرواتب والعمولات'], ['workerRequests', 'السلف وطلبات العاملين']] },
  { id: 'catalog', label: 'الكتالوج', iconSection: 'services', defaultSection: 'services', sections: [['services', 'الخدمات والتصنيفات'], ['packages', 'الباقات'], ['offers', 'العروض'], ['coupons', 'الكوبونات']] },
  { id: 'inventory', label: 'المخزون', iconSection: 'inventory', defaultSection: 'inventory', sections: [['inventory', 'البضاعة وحركات المخزون'], ['drinks', 'المشروبات'], ['branchNeeds', 'النواقص واحتياجات الفروع']] },
  { id: 'reports', label: 'التقارير', iconSection: 'revenue', defaultSection: 'revenue', sections: [['revenue', 'الإيرادات والتقارير']] },
  { id: 'marketing', label: 'التسويق', iconSection: 'campaigns', defaultSection: 'campaigns', sections: [['campaigns', 'الحملات والتواصل'], ['adminAssistant', 'مساعد التسويق']] },
  { id: 'website', label: 'إدارة الموقع', iconSection: 'websiteContent', defaultSection: 'websiteContent', sections: [['websiteContent', 'محتوى الموقع'], ['mobileContent', 'المحتوى المرئي'], ['gallery', 'الصور'], ['results', 'النتائج'], ['hairMedia', 'أنظمة الشعر'], ['celebrities', 'الشخصيات'], ['posts', 'المنشورات'], ['reviews', 'التقييمات'], ['faqs', 'الأسئلة الشائعة']] },
  { id: 'settings', label: 'الإعدادات والصلاحيات', iconSection: 'settings', defaultSection: 'settings', sections: [['settings', 'إعدادات النظام'], ['personalSettings', 'إعداداتي'], ['users', 'الحسابات والصلاحيات'], ['activity', 'سجل النشاط'], ['schedule', 'المواعيد والإجازات']] }
]);

const workspaceById = new Map(UNIFIED_WORKSPACES.map(workspace => [workspace.id, workspace]));
const workspaceBySection = new Map(UNIFIED_WORKSPACES.flatMap(workspace => workspace.sections.map(([id]) => [id, workspace])));
for (const workspace of UNIFIED_WORKSPACES) for (const [, , sectionId] of workspace.actions || []) workspaceBySection.set(sectionId, workspace);
workspaceBySection.set('workerTargets', workspaceById.get('team'));

export function unifiedWorkspaceForSection(sectionId) {
  return workspaceBySection.get(sectionId) || null;
}

export function unifiedWorkspaceEntries(canOpen = () => true) {
  return UNIFIED_WORKSPACES.map(workspace => ({
    ...workspace,
    sections: workspace.sections.filter(([id]) => canOpen(id)),
    actions: (workspace.actions || []).filter(([, , id]) => canOpen(id))
  })).filter(workspace => workspace.sections.length || workspace.actions.length);
}

function routeIcon(sectionId, root) {
  const source = root.querySelector(`[data-section="${sectionId}"] .nav-icon`);
  const icon = source?.cloneNode(true) || root.createElement('span');
  icon.classList?.add('unified-workspace-icon');
  icon.setAttribute?.('aria-hidden', 'true');
  return icon;
}

export function mountUnifiedWorkspaceNavigation(nav, root = document) {
  if (!nav) return;
  nav.classList.add('unified-navigation');
  let links = nav.querySelector(':scope > .unified-workspace-links');
  if (!links) {
    links = root.createElement('div');
    links.className = 'unified-workspace-links';
    links.setAttribute('aria-label', 'مساحات العمل');
    const label = nav.querySelector(':scope > .sidebar-menu-label');
    label ? label.after(links) : nav.prepend(links);
  }
  links.replaceChildren();
  for (const workspace of UNIFIED_WORKSPACES) {
    const button = root.createElement('button');
    button.type = 'button';
    button.dataset.unifiedWorkspace = workspace.id;
    button.append(routeIcon(workspace.iconSection, root));
    const label = root.createElement('span');
    label.textContent = workspace.label;
    button.append(label);
    links.append(button);
  }
}

export function syncUnifiedWorkspaceNavigation(root = document, canOpen = () => true, activeSection = '') {
  const activeWorkspace = unifiedWorkspaceForSection(activeSection);
  for (const button of root.querySelectorAll('[data-unified-workspace]')) {
    const workspace = workspaceById.get(button.dataset.unifiedWorkspace);
    const available = workspace && [...workspace.sections.map(([id]) => id), ...(workspace.actions || []).map(([, , id]) => id)].some(canOpen);
    button.hidden = !available;
    button.classList.toggle('active', available && activeWorkspace?.id === workspace.id);
    if (available && activeWorkspace?.id === workspace.id) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
}

export function syncUnifiedWorkspaceTabs(sectionId, canOpen = () => true, navigate = () => {}, root = document) {
  const main = root.querySelector('.admin-main');
  if (!main) return;
  let nav = root.querySelector('#unifiedWorkspaceTabs');
  if (!nav) {
    nav = root.createElement('nav');
    nav.id = 'unifiedWorkspaceTabs';
    nav.className = 'unified-workspace-tabs';
    nav.setAttribute('aria-label', 'تبويبات مساحة العمل');
    const anchor = main.querySelector('.desktop-primary-nav') || main.querySelector('.cashier-header') || main.querySelector('.admin-header');
    anchor ? anchor.after(nav) : main.prepend(nav);
  }
  const workspace = unifiedWorkspaceForSection(sectionId);
  if (!workspace || sectionId === 'workspaceHome') {
    nav.hidden = true;
    nav.replaceChildren();
    return;
  }
  const tabs = [
    ...workspace.sections.map(([id, label]) => ({ id, label, sectionId: id })),
    ...(workspace.actions || []).map(([id, label, targetSection]) => ({ id, label, sectionId: targetSection, action: id }))
  ].filter(tab => canOpen(tab.sectionId));
  if (tabs.length < 2) {
    nav.hidden = true;
    nav.replaceChildren();
    return;
  }
  nav.hidden = false;
  nav.dataset.workspace = workspace.id;
  nav.replaceChildren();
  const heading = root.createElement('div');
  heading.className = 'unified-workspace-heading';
  const eyebrow = root.createElement('small');
  eyebrow.textContent = 'مساحة العمل';
  const title = root.createElement('strong');
  title.textContent = workspace.label;
  heading.append(eyebrow, title);
  const tabList = root.createElement('div');
  tabList.className = 'unified-workspace-tab-list';
  const bookingDate = root.querySelector('#bookingDateFilter')?.value || '';
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const todayBookingsSelected = workspace.id === 'bookings' && sectionId === 'bookings' && bookingDate === today;
  for (const tab of tabs) {
    const button = root.createElement('button');
    button.type = 'button';
    button.dataset.unifiedWorkspaceTab = tab.id;
    button.dataset.sectionTarget = tab.sectionId;
    if (tab.action) button.dataset.workspaceAction = tab.action;
    button.textContent = tab.label;
    const selected = tab.action === 'todayBookings'
      ? todayBookingsSelected
      : sectionId === tab.sectionId && !(tab.sectionId === 'bookings' && todayBookingsSelected);
    button.classList.toggle('active', selected);
    if (selected) button.setAttribute('aria-current', 'page');
    button.addEventListener('click', () => navigate(tab.sectionId, tab.action));
    tabList.append(button);
  }
  nav.append(heading, tabList);
}

// Kept as a compatibility export for focused tests and older importers.
export function syncAdminWorkspace(role, canOpen, root = document) {
  root.querySelector('#adminHomeShortcuts')?.remove();
  if (typeof root.querySelectorAll === 'function') syncUnifiedWorkspaceNavigation(root, canOpen);
}
