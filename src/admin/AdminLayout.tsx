import React, { useState, useEffect } from 'react';
import { Link, useLocation, Outlet } from 'react-router-dom';
import { 
  LayoutDashboard, 
  Users, 
  Bell, 
  Inbox, 
  LogOut, 
  ExternalLink, 
  Menu, 
  X, 
  ShieldCheck,
  GraduationCap,
  Link2,
  BookOpen,
  FileSpreadsheet,
  ChevronDown,
  ChevronUp,
  Settings,
  MessageCircle
} from 'lucide-react';
import { useAdminAuth } from './AdminAuthContext';
import { Button } from '../components/ui/Button';
import { siteConfig } from '../content/siteConfig';
import { 
  fetchFormsForSidebar, 
  subscribeFormsChange, 
  FormSidebarItem 
} from '../lib/dataStore';

export const AdminLayout: React.FC = () => {
  const { userEmail, logout } = useAdminAuth();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarForms, setSidebarForms] = useState<FormSidebarItem[]>([]);
  const [formsExpanded, setFormsExpanded] = useState(false);

  useEffect(() => {
    let isMounted = true;
    const loadSidebarForms = async () => {
      try {
        const forms = await fetchFormsForSidebar();
        if (isMounted) {
          setSidebarForms(forms);
        }
      } catch (err) {
        console.error('Error fetching forms for sidebar:', err);
      }
    };

    loadSidebarForms();
    const unsub = subscribeFormsChange(() => {
      loadSidebarForms();
    });

    return () => {
      isMounted = false;
      unsub();
    };
  }, []);

  const navItems = [
    { label: 'Dashboard', path: '/admin', icon: LayoutDashboard },
    { label: 'Admissions', path: '/admin/admissions', icon: GraduationCap },
    { label: 'Forms', path: '/admin/forms', icon: FileSpreadsheet, isForms: true },
    { label: 'Enquiries', path: '/admin/enquiries', icon: Inbox },
    { label: 'WhatsApp Groups', path: '/admin/whatsapp-groups', icon: MessageCircle },
    { label: 'Syllabus', path: '/admin/syllabus', icon: BookOpen },
    { label: 'Important Links', path: '/admin/links', icon: Link2 },
    { label: 'Staff Directory', path: '/admin/staff', icon: Users },
    { label: 'Notices & Circulars', path: '/admin/notices', icon: Bell },
  ];

  // Forms sub-list collapse threshold
  const visibleForms = formsExpanded ? sidebarForms : sidebarForms.slice(0, 6);
  const totalNewResponses = sidebarForms.reduce((sum, f) => sum + (f.new_responses_count || 0), 0);

  const renderFormsSublist = (onItemClick?: () => void) => (
    <div className="ml-5 pl-2.5 border-l-2 border-slate-200 my-1 space-y-0.5">
      {/* Manage forms link */}
      <Link
        to="/admin/forms"
        onClick={onItemClick}
        className={`flex items-center gap-2 px-2.5 py-1.5 rounded text-xs font-semibold transition-colors ${
          location.pathname === '/admin/forms'
            ? 'text-brand font-bold bg-brand/5'
            : 'text-slate-600 hover:text-navy hover:bg-slate-100'
        }`}
      >
        <Settings className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        <span>Manage forms</span>
      </Link>

      {/* List of dynamic forms */}
      {visibleForms.map((form) => {
        const isResponsesActive = location.pathname === `/admin/forms/${form.id}/responses`;
        return (
          <Link
            key={form.id}
            to={`/admin/forms/${form.id}/responses`}
            onClick={onItemClick}
            className={`flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded text-xs transition-colors ${
              isResponsesActive
                ? 'bg-brand text-white font-bold'
                : 'text-slate-700 hover:text-navy hover:bg-slate-100'
            }`}
            title={form.title}
          >
            <span className="truncate">{form.title}</span>
            {form.new_responses_count > 0 && (
              <span
                className={`shrink-0 px-1.5 py-0.5 text-2xs font-extrabold rounded-full ${
                  isResponsesActive
                    ? 'bg-accent text-navy'
                    : 'bg-accent text-navy shadow-2xs'
                }`}
                title={`${form.new_responses_count} new response${form.new_responses_count > 1 ? 's' : ''}`}
              >
                {form.new_responses_count}
              </span>
            )}
          </Link>
        );
      })}

      {/* Collapse / Expand toggle button if > 6 forms */}
      {sidebarForms.length > 6 && (
        <button
          type="button"
          onClick={() => setFormsExpanded(!formsExpanded)}
          className="w-full flex items-center justify-between px-2.5 py-1 text-2xs font-bold text-brand hover:text-brand-dark hover:underline transition-colors pt-1"
        >
          <span>{formsExpanded ? 'Show fewer' : `+${sidebarForms.length - 6} more forms`}</span>
          {formsExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
        </button>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-surface-light flex flex-col font-sans text-ink">
      {/* Top Header */}
      <header className="sticky top-0 z-40 bg-navy-dark text-white border-b-2 border-brand shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between h-16">
          {/* Brand Logo / Portal Label */}
          <div className="flex items-center gap-3">
            <Link to="/admin" className="flex items-center gap-2.5 focus-ring-navy rounded py-1 pr-2">
              <div className="w-9 h-9 rounded bg-white flex items-center justify-center p-0.5 shadow-sm border border-navy-border shrink-0">
                <img
                  src="/images/Logos/College Logo.png"
                  alt="C.N.S. College Logo"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="text-left">
                <span className="font-extrabold text-sm sm:text-base text-white block leading-tight">
                  C.N.S. Admin
                </span>
                <span className="text-[10px] text-slate-300 font-mono block">
                  Kannauj Management Portal
                </span>
              </div>
            </Link>
          </div>

          {/* Right Header Controls */}
          <div className="flex items-center gap-3">
            <Link
              to="/"
              target="_blank"
              className="hidden lg:inline-flex items-center gap-1.5 text-xs text-slate-300 hover:text-white px-2.5 py-1 rounded hover:bg-navy-surface transition-colors"
            >
              <span>Public Website</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>

            <div className="hidden sm:flex items-center gap-2 text-xs text-slate-300 bg-navy-surface px-3 py-1.5 rounded border border-navy-border">
              <ShieldCheck className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
              <span className="truncate max-w-[150px]">{userEmail || 'Admin'}</span>
            </div>

            <Button
              variant="ghost"
              size="sm"
              onClick={logout}
              className="hidden md:inline-flex text-slate-300 hover:text-white hover:bg-navy-surface focus-ring-navy"
              leftIcon={<LogOut className="w-4 h-4" aria-hidden="true" />}
            >
              Sign Out
            </Button>

            {/* Mobile Menu Hamburger */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden p-2 rounded text-slate-300 hover:text-white focus-ring-navy"
              aria-label="Toggle admin navigation menu"
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden bg-navy-surface border-t border-navy-border px-4 py-3 space-y-1 max-h-[85vh] overflow-y-auto">
            <div className="pb-2 mb-2 border-b border-navy-border text-xs text-slate-300 flex items-center justify-between">
              <span>Signed in as:</span>
              <span className="font-semibold text-accent truncate max-w-[200px]">{userEmail}</span>
            </div>

            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive =
                item.path === '/admin'
                  ? location.pathname === '/admin'
                  : location.pathname === item.path || location.pathname.startsWith(item.path + '/');

              return (
                <div key={item.path} className="space-y-0.5">
                  <Link
                    to={item.path}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center justify-between px-3 py-2.5 rounded text-sm font-semibold transition-colors ${
                      isActive
                        ? 'bg-brand text-white'
                        : 'text-slate-200 hover:bg-navy-dark hover:text-white'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4" aria-hidden="true" />
                      <span>{item.label}</span>
                    </div>
                    {item.isForms && totalNewResponses > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full text-2xs font-extrabold bg-accent text-navy">
                        {totalNewResponses}
                      </span>
                    )}
                  </Link>

                  {/* Forms Sub-list in mobile drawer */}
                  {item.isForms && renderFormsSublist(() => setMobileMenuOpen(false))}
                </div>
              );
            })}

            <div className="pt-3 mt-2 border-t border-navy-border flex flex-col gap-2">
              <Link
                to="/"
                target="_blank"
                className="flex items-center justify-between text-xs text-slate-300 hover:text-white py-1"
              >
                <span>View Public College Website</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>

              <Button
                variant="danger"
                size="sm"
                className="w-full mt-1"
                onClick={() => {
                  setMobileMenuOpen(false);
                  logout();
                }}
                leftIcon={<LogOut className="w-4 h-4" />}
              >
                Sign Out
              </Button>
            </div>
          </div>
        )}
      </header>

      {/* Main Administrative Container with Sidebar */}
      <div className="flex-1 flex max-w-7xl w-full mx-auto">
        {/* Desktop Sidebar Navigation */}
        <aside className="hidden md:flex flex-col w-64 bg-white border-r border-border-subtle shrink-0 p-4 min-h-[calc(100vh-4rem)]">
          <div className="text-2xs font-bold text-ink-muted uppercase tracking-wider mb-2 px-2">
            Navigation
          </div>
          <nav className="space-y-1 flex-1" aria-label="Admin Sidebar">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive =
                item.path === '/admin'
                  ? location.pathname === '/admin'
                  : location.pathname === item.path || location.pathname.startsWith(item.path + '/');

              return (
                <div key={item.path} className="space-y-0.5">
                  <Link
                    to={item.path}
                    className={`flex items-center justify-between px-3 py-2 rounded-md text-sm font-semibold transition-colors focus-ring-navy ${
                      isActive && !item.isForms
                        ? 'bg-brand text-white shadow-xs'
                        : item.isForms && location.pathname.startsWith('/admin/forms')
                        ? 'bg-brand/10 text-brand font-bold'
                        : 'text-slate-700 hover:bg-slate-100 hover:text-navy'
                    }`}
                    aria-current={isActive ? 'page' : undefined}
                  >
                    <div className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{item.label}</span>
                    </div>
                    {item.isForms && totalNewResponses > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full text-2xs font-extrabold bg-accent text-navy">
                        {totalNewResponses}
                      </span>
                    )}
                  </Link>

                  {/* Forms Sub-list in Desktop Sidebar */}
                  {item.isForms && renderFormsSublist()}
                </div>
              );
            })}
          </nav>
        </aside>

        {/* Main Administrative Workspace */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>

      {/* Admin Footer */}
      <footer className="bg-surface border-t border-border-subtle py-4 px-6 text-center text-xs text-ink-light">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>{siteConfig.collegeName} &bull; Administrative Console</span>
          <div className="flex items-center gap-3">
            <Link to="/" className="text-brand hover:underline">
              Public Website &rarr;
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
};
