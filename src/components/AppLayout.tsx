import React, { Suspense } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { ErrorBoundary } from './ErrorBoundary';
import { Header } from './Header';
import { Navigation } from './Navigation';
import { Sidebar } from './Sidebar';
import { Loading } from './ui';

export const AppLayout: React.FC = () => {
  const { pathname } = useLocation();
  return (
    <div className="min-h-screen bg-[#131315] text-[#e5e1e4] antialiased">
      <Sidebar />
      <div className="md:pl-64 flex flex-col min-h-screen">
        <Header />
        <main className="flex-1 pt-16">
          {/* Inside the layout, so the navigation stays while a page loads or if it fails. */}
          <ErrorBoundary key={pathname}>
            <Suspense fallback={<Loading />}>
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>
      <Navigation />
    </div>
  );
};
