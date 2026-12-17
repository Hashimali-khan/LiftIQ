import React from 'react';

/** An honest stand-in for routes that later stages build. */
export const PlaceholderPage: React.FC<{ title: string }> = ({ title }) => (
  <section className="max-w-lg mx-auto px-4 py-16 text-center space-y-2 text-[#e5e1e4]">
    <h1 className="font-['Space_Grotesk'] text-2xl font-bold">{title}</h1>
    <p className="text-sm text-[#a78b7d]">This page hasn't been built yet.</p>
  </section>
);
