'use client';

import React, { Suspense } from 'react';
import { RefreshCw } from 'lucide-react';
import LoginPage from '../login/page';

export default function SignupPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[75vh] flex items-center justify-center text-xs text-[#64748b]">
          <RefreshCw className="w-4 h-4 animate-spin mr-2" />
          <span>Loading registration…</span>
        </div>
      }
    >
      <LoginPage defaultMode="SIGNUP" />
    </Suspense>
  );
}
