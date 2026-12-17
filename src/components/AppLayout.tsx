import React from 'react';
import { Outlet } from 'react-router-dom';
import { Header } from './Header';
import { Navigation } from './Navigation';
import { Sidebar } from './Sidebar';

export const AppLayout: React.FC = () => (
  <div className="min-h-screen bg-[#131315] text-[#e5e1e4] antialiased">
    <Sidebar />
    <div className="md:pl-64 flex flex-col min-h-screen">
      <Header />
      <main className="flex-1 pt-16">
        <Outlet />
      </main>
    </div>
    <Navigation />
  </div>
);
