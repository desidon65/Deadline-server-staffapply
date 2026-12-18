import React from 'react';
import type { AppView } from './PortalHeader.tsx';

interface PortalFooterProps {
  onNavigate: (view: AppView, sectionId?: string) => void;
}

export function PortalFooter({ onNavigate }: PortalFooterProps) {
  return (
    <footer className="border-t border-white/8 bg-[#18191c]">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="flex flex-col gap-8 md:flex-row md:items-start md:justify-between">
          <div className="space-y-2.5 max-w-md">
            <p className="font-display text-lg font-bold tracking-tight text-white">
              DEADLINE | INDIAN
            </p>
            <p className="text-sm text-[#b5bac1]">
              Built for the community. Powered by dedication.
            </p>
            <p className="text-xs text-[#80848e]">
              Official Staff Recruitment Portal · VC Moderator · Ticket Support Staff · Chat Moderator
            </p>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:gap-14 text-sm">
            <div className="space-y-2.5">
              <p className="font-semibold text-white">Recruitment</p>
              <ul className="space-y-2 text-[#b5bac1]">
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('portal', 'roles')}
                    className="hover:text-white transition-colors"
                  >
                    Staff Positions
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('portal', 'requirements')}
                    className="hover:text-white transition-colors"
                  >
                    Requirements
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('apply')}
                    className="hover:text-white transition-colors"
                  >
                    Apply Now
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('portal', 'status-check')}
                    className="hover:text-white transition-colors"
                  >
                    Check Status
                  </button>
                </li>
              </ul>
            </div>

            <div className="space-y-2.5">
              <p className="font-semibold text-white">Legal &amp; Support</p>
              <ul className="space-y-2 text-[#b5bac1]">
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('privacy')}
                    className="hover:text-white transition-colors"
                  >
                    Privacy Policy
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('terms')}
                    className="hover:text-white transition-colors"
                  >
                    Terms &amp; Conditions
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('support')}
                    className="hover:text-white transition-colors"
                  >
                    Contact Support
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('admin')}
                    className="hover:text-white transition-colors"
                  >
                    Staff Admin Portal
                  </button>
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-10 border-t border-white/8 pt-6 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between text-xs text-[#80848e]">
          <p>© 2026 Deadline | Indian. All Rights Reserved.</p>
          <p>Deadline | Indian – Staff Recruitment Portal</p>
        </div>
      </div>
    </footer>
  );
}
