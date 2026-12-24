import React, { useEffect, useState } from 'react';
import { ThemeProvider } from './components/ThemeProvider';
import { Toaster } from './components/ui/sonner';
import ErrorBoundary from './components/ErrorBoundary';
import Dashboard from './Dashboard';
import Login from './pages/Login';

export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);

  // Check if user is authenticated on mount
  useEffect(() => {
    const verifyAuth = async () => {
      try {
        const token = localStorage.getItem('csat_token');
        if (!token) {
          setIsCheckingAuth(false);
          return;
        }

        // Verify token is still valid
        const res = await fetch('/api/auth/verify', {
          headers: { 'Authorization': `Bearer ${token}` }
        });

        if (res.ok) {
          const data = await res.json();
          if (data.success) {
            setIsAuthenticated(true);
          } else {
            // Token invalid, clear it
            localStorage.removeItem('csat_token');
            localStorage.removeItem('csat_user');
            localStorage.removeItem('userEmail');
          }
        } else {
          // Token invalid, clear it
          localStorage.removeItem('csat_token');
          localStorage.removeItem('csat_user');
          localStorage.removeItem('userEmail');
        }
      } catch (e) {
        // Error verifying, clear auth data
        localStorage.removeItem('csat_token');
        localStorage.removeItem('csat_user');
        localStorage.removeItem('userEmail');
      } finally {
        setIsCheckingAuth(false);
      }
    };

    verifyAuth();
  }, []);

  const handleLoginSuccess = () => {
    setIsAuthenticated(true);
  };

  const handleLogout = () => {
    localStorage.removeItem('csat_token');
    localStorage.removeItem('csat_user');
    localStorage.removeItem('userEmail');
    setIsAuthenticated(false);
  };

  // Show loading state while checking authentication
  if (isCheckingAuth) {
    return (
      <ThemeProvider>
        <div className="flex min-h-screen items-center justify-center bg-background">
          <div className="animate-spin h-8 w-8 border-2 border-primary border-t-transparent rounded-full"></div>
        </div>
        <Toaster position="top-center" richColors />
      </ThemeProvider>
    );
  }

  return (
    <ErrorBoundary>
      <ThemeProvider>
        {isAuthenticated ? (
          <>
            <Dashboard onLogout={handleLogout} />
            <Toaster position="top-center" richColors />
          </>
        ) : (
          <Login onLoginSuccess={handleLoginSuccess} />
        )}
      </ThemeProvider>
    </ErrorBoundary>
  );
}
