import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';

export type AppView = 'portal' | 'apply' | 'admin' | 'privacy' | 'terms' | 'support';

interface PortalHeaderProps {
  currentView: AppView;
  isRecruitmentOpen: boolean;
  onNavigate: (view: AppView, sectionId?: string) => void;
}

export function PortalHeader({
  currentView,
  isRecruitmentOpen,
  onNavigate,
}: PortalHeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLinkClick = (view: AppView, sectionId?: string) => {
    setMobileMenuOpen(false);
    onNavigate(view, sectionId);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-white/8 bg-[#1e1f22]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => handleLinkClick('portal')}
          className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 hover:text-[#dee0fc] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5865f2] rounded"
        >
          Deadline | Indian
        </button>

        {/* Zone 2: Concise single-line text navigation links */}
        <nav
          aria-label="Primary Navigation"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-[#b5bac1]"
        >
          <button
            type="button"
            onClick={() => handleLinkClick('portal', 'roles')}
            className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Roles
          </button>
          <button
            type="button"
            onClick={() => handleLinkClick('portal', 'requirements')}
            className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Requirements
          </button>
          <button
            type="button"
            onClick={() => handleLinkClick('portal', 'terms')}
            className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Terms
          </button>
          <button
            type="button"
            onClick={() => handleLinkClick('portal', 'status-check')}
            className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Status
          </button>
          <button
            type="button"
            onClick={() => handleLinkClick('admin')}
            className={`hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 ${
              currentView === 'admin' ? 'text-white underline' : ''
            }`}
          >
            Admin
          </button>
        </nav>

        {/* Zone 3: Primary Action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => handleLinkClick('apply')}
            disabled={!isRecruitmentOpen && currentView !== 'apply'}
            className="hidden sm:inline-flex items-center justify-center rounded-lg bg-[#5865f2] px-4 py-2 text-sm font-semibold text-white shadow-[0_0_20px_rgba(88,101,242,0.3)] hover:bg-[#4752c4] disabled:bg-[#3f4147] disabled:text-[#80848e] disabled:shadow-none disabled:cursor-not-allowed transition-all duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5865f2] focus-visible:ring-offset-2 focus-visible:ring-offset-[#1e1f22]"
          >
            {isRecruitmentOpen ? 'Apply Now' : 'Recruitment Closed'}
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center rounded-lg p-2 text-[#b5bac1] hover:bg-[#2b2d31] hover:text-white transition-colors"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="md:hidden border-t border-white/8 bg-[#2b2d31] px-4 py-4 space-y-2">
          <button
            type="button"
            onClick={() => handleLinkClick('portal', 'roles')}
            className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#b5bac1] hover:bg-[#313338] hover:text-white"
          >
            Roles
          </button>
          <button
            type="button"
            onClick={() => handleLinkClick('portal', 'requirements')}
            className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#b5bac1] hover:bg-[#313338] hover:text-white"
          >
            Requirements
          </button>
          <button
            type="button"
            onClick={() => handleLinkClick('portal', 'terms')}
            className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#b5bac1] hover:bg-[#313338] hover:text-white"
          >
            Terms &amp; Conditions
          </button>
          <button
            type="button"
            onClick={() => handleLinkClick('portal', 'status-check')}
            className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#b5bac1] hover:bg-[#313338] hover:text-white"
          >
            Application Status
          </button>
          <button
            type="button"
            onClick={() => handleLinkClick('admin')}
            className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#b5bac1] hover:bg-[#313338] hover:text-white"
          >
            Admin Dashboard
          </button>
          <button
            type="button"
            onClick={() => handleLinkClick('apply')}
            disabled={!isRecruitmentOpen}
            className="mt-2 w-full rounded-lg bg-[#5865f2] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#4752c4] disabled:bg-[#3f4147] disabled:text-[#80848e]"
          >
            {isRecruitmentOpen ? 'Apply Now' : 'Recruitment Closed'}
          </button>
        </div>
      )}
    </header>
  );
}
