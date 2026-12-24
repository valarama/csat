import React, { useEffect } from 'react';
import { PanelLeft, FolderOpen, MessageSquare, BarChart3, Settings, LogOut } from 'lucide-react';
import { Button } from './ui/button';
import { Switch } from './ui/switch';
import { Label } from './ui/label';
import { Separator } from './ui/separator';
import { cn } from '../lib/utils';

const navItems = [
  { id: 'projects', label: 'Projects', icon: FolderOpen },
  { id: 'feedback', label: 'Feedback', icon: MessageSquare },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
];

// Authorized admin email addresses (Feature 4)
const ADMIN_EMAILS = [
  'kalpana.anand@mastechdigital.com',
  'ramamurthy.valavandan@mastechdigital.com',
  'madhu.vamsituraka@mastechdigital.com',
  'ranganath.ramakrishna@mastechdigital.com',
  'lavanya@mastechdigital.com',
  'yatindra.pabbati@mastechdigital.com',
  'ajay.et@mastechdigital.com',
  'arunkumar.g@mastechdigital.com',
];

export function Sidebar({ activeTab, setActiveTab, isAdmin, setIsAdmin, sidebarOpen, setSidebarOpen, onLogout }) {
  // Get current user's email and determine if they're an admin (Feature 4)
  const userEmail = (localStorage.getItem('userEmail') || '').toLowerCase();
  const isUserAdmin = ADMIN_EMAILS.includes(userEmail);

  // Force adminMode OFF for non-admin users
  useEffect(() => {
    if (!isUserAdmin) {
      setIsAdmin(false);
    }
  }, [isUserAdmin, setIsAdmin]);

  const handleLogout = () => {
    if (onLogout) {
      onLogout();
    }
  };
  return (
    <>
      {/* Sidebar */}
      <div
        className={cn(
          "hidden md:flex w-56 h-full transition-all duration-200 ease-in-out border-r border-border bg-sidebar text-sidebar-foreground flex-col",
          !sidebarOpen && "md:hidden"
        )}
      >
        {/* Sidebar label */}
        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider px-3 pt-4 pb-2">
          Customer Satisfaction Platform
        </p>

        {/* Navigation */}
        <nav className="flex-1 overflow-auto p-3 space-y-1">
          {navItems.map(item => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={cn(
                  "w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors",
                  isActive
                    ? "bg-sidebar-accent text-sidebar-accent-foreground font-medium"
                    : "text-sidebar-foreground hover:bg-sidebar-accent/50 hover:text-sidebar-accent-foreground"
                )}
              >
                <Icon className="h-5 w-5" />
                {item.label}
              </button>
            );
          })}

          {/* Admin tab - only show when admin user and admin mode on */}
          {isUserAdmin && isAdmin && (
            <button
              onClick={() => setActiveTab('admin')}
              className={cn(
                "w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors",
                activeTab === 'admin'
                  ? "bg-sidebar-accent text-sidebar-accent-foreground font-medium"
                  : "text-sidebar-foreground hover:bg-sidebar-accent/50 hover:text-sidebar-accent-foreground"
              )}
            >
              <Settings className="h-5 w-5" />
              Admin
            </button>
          )}
        </nav>

        {/* Admin Mode Toggle - only for authorized admin users */}
        {isUserAdmin && (
          <div className="p-3 border-t border-border space-y-3">
            <div className="flex items-center justify-between px-2">
              <div className="flex items-center gap-2">
                <Settings className="h-4 w-4 text-muted-foreground" />
                <span className="text-xs text-muted-foreground">Admin Mode</span>
              </div>
              <Switch
                checked={isAdmin}
                onCheckedChange={(checked) => {
                  setIsAdmin(checked);
                  if (!checked && activeTab === 'admin') {
                    setActiveTab('projects');
                  }
                }}
              />
            </div>
          </div>
        )}

        {/* Logout Button */}
        <div className={cn("px-3 pb-3", isUserAdmin && "border-t border-border pt-2")}>
          <Button
            variant="ghost"
            className="w-full justify-start gap-2 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
            onClick={handleLogout}
          >
            <LogOut className="h-4 w-4" />
            Logout
          </Button>
        </div>
      </div>

      {/* Mobile sidebar toggle button - injected into header */}
      {/* (handled by Header component) */}
    </>
  );
}
