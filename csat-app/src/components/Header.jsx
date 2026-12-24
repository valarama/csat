import React from 'react';
import { Menu, Sun, Moon } from 'lucide-react';
import { Button } from './ui/button';
import { Separator } from './ui/separator';
import { useTheme } from './ThemeProvider';
import { cn } from '../lib/utils';

export function Header({ sidebarOpen, setSidebarOpen }) {
  const { theme, toggleTheme } = useTheme();

  return (
    <header className="sticky top-0 z-50 h-14 bg-slate-900 border-b border-slate-800 flex items-center gap-2 px-4">
      {/* Sidebar toggle (visible only on mobile/tablet) */}
      <Button
        onClick={() => setSidebarOpen(!sidebarOpen)}
        variant="ghost"
        size="icon"
        className="md:hidden text-slate-200 hover:text-white"
      >
        <Menu className="h-5 w-5" />
      </Button>

      {/* Separator */}
      <Separator orientation="vertical" className="h-4 mx-2 md:hidden bg-slate-700" />

      {/* Logo */}
      <div className="flex items-center gap-2 flex-1 md:flex-none">
        <img src="/mastech-digital-logo.svg" alt="Mastech Digital" className="h-8 w-auto" />
      </div>

      {/* Spacer */}
      <div className="ml-auto md:ml-auto" />

      {/* Right side controls */}
      <div className="flex items-center gap-2">
        {/* Theme toggle */}
        <Button
          onClick={toggleTheme}
          variant="ghost"
          size="icon"
          className="h-9 w-9 text-slate-200 hover:text-white"
          title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
        >
          {theme === 'light' ? (
            <Moon className="h-4 w-4" />
          ) : (
            <Sun className="h-4 w-4" />
          )}
        </Button>
      </div>
    </header>
  );
}
