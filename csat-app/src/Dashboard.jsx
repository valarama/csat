import React, { useState } from 'react';
import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { ProjectsTab } from './components/tabs/ProjectsTab';
import { FeedbackTab } from './components/tabs/FeedbackTab';
import { AnalyticsTab } from './components/tabs/AnalyticsTab';
import { AdminTab } from './components/tabs/AdminTab';

export default function Dashboard({ onLogout }) {
  console.log('Dashboard component rendering');
  const [activeTab, setActiveTab] = useState('projects');
  const [isAdmin, setIsAdmin] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);

  const renderTab = () => {
    try {
      switch (activeTab) {
        case 'projects':
          return <ProjectsTab />;
        case 'feedback':
          return <FeedbackTab />;
        case 'analytics':
          return <AnalyticsTab />;
        case 'admin':
          return isAdmin ? <AdminTab /> : <ProjectsTab />;
        default:
          return <ProjectsTab />;
      }
    } catch (e) {
      console.error('Dashboard: Error rendering tab:', e);
      return <div style={{ padding: '20px', color: 'red' }}>Error loading tab: {e.message}</div>;
    }
  };

  return (
    <div className="min-h-screen w-full flex flex-col bg-background text-foreground">
      {/* Header */}
      <Header sidebarOpen={sidebarOpen} setSidebarOpen={setSidebarOpen} />

      {/* Main content area */}
      <div className="flex flex-1 w-full overflow-hidden relative">
        {/* Sidebar */}
        <Sidebar
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          isAdmin={isAdmin}
          setIsAdmin={setIsAdmin}
          sidebarOpen={sidebarOpen}
          setSidebarOpen={setSidebarOpen}
          onLogout={onLogout}
        />

        {/* Content */}
        <main className="flex-1 flex flex-col overflow-hidden w-full">
          {renderTab()}
        </main>
      </div>
    </div>
  );
}
