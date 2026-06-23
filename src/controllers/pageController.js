export const pageController = {
  login(_req, res) {
    return res.render('auth/login', {
      title: 'Login',
    });
  },

  dashboard(_req, res) {
    return res.render('dashboard/index', {
      title: 'Dashboard',
      activeNav: 'dashboard',
      pageScript: '/js/dashboard.js',
    });
  },

  inbox(_req, res) {
    return res.render('inbox/index', {
      title: 'Inbox',
      activeNav: 'inbox',
      pageScript: '/js/inbox.js',
    });
  },

  pipeline(_req, res) {
    return res.render('pipeline/index', {
      title: 'Pipeline',
      activeNav: 'pipeline',
      pageScript: '/js/pipeline.js',
    });
  },

  leads(_req, res) {
    return res.render('leads/index', {
      title: 'Leads',
      activeNav: 'leads',
      pageScript: '/js/leads.js',
    });
  },

  leadDetail(req, res) {
    return res.render('leads/detail', {
      title: 'Lead Details',
      activeNav: 'leads',
      leadId: req.params.id,
      pageScript: '/js/lead-detail.js',
    });
  },

  tasks(_req, res) {
    return res.render('tasks/index', {
      title: 'Tasks',
      activeNav: 'tasks',
      pageScript: '/js/tasks.js',
    });
  },

  templates(_req, res) {
    return res.render('templates/index', {
      title: 'Templates',
      activeNav: 'templates',
      pageScript: '/js/templates.js',
    });
  },

  reports(_req, res) {
    return res.render('reports/index', {
      title: 'Reports',
      activeNav: 'reports',
      pageScript: '/js/reports.js',
    });
  },

  activities(_req, res) {
    return res.render('activities/index', {
      title: 'Activities',
      activeNav: 'activities',
      pageScript: '/js/activities.js',
    });
  },

  users(_req, res) {
    return res.render('users/index', {
      title: 'Team',
      activeNav: 'users',
      pageScript: '/js/users.js',
    });
  },

  settings(_req, res) {
    return res.render('settings/index', {
      title: 'Settings',
      activeNav: 'settings',
      pageScript: '/js/settings.js',
    });
  },
};
