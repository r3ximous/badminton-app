'use client';

import { useEffect, useState } from 'react';

export default function Home() {
  const [isOnline, setIsOnline] = useState(true);

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(err => {
        console.error('Service Worker registration failed:', err);
      });
    }

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return (
    <main className="min-h-screen bg-gradient-to-b from-blue-50 to-white">
      <div className="container mx-auto px-4 py-12 max-w-md">
        <div className="space-y-8">
          <div className="text-center">
            <h1 className="text-4xl font-bold text-gray-900 mb-2">
              🏸 Badminton Tracker
            </h1>
            <p className="text-gray-600">
              Track sessions, games, and climb the leaderboard
            </p>
          </div>

          <div className="bg-white rounded-lg shadow-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-gray-700">Status</span>
              <span className={`px-3 py-1 rounded-full text-sm font-medium ${
                isOnline
                  ? 'bg-green-100 text-green-800'
                  : 'bg-red-100 text-red-800'
              }`}>
                {isOnline ? '🟢 Online' : '🔴 Offline'}
              </span>
            </div>
            <div className="text-sm text-gray-500">
              <p>✅ PWA initialized</p>
              <p>✅ Service Worker registered</p>
              <p>✅ Ready for development</p>
            </div>
          </div>

          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <h2 className="font-semibold text-gray-900 mb-2">Next Steps</h2>
            <ul className="text-sm text-gray-700 space-y-1">
              <li>• Configure Supabase environment variables</li>
              <li>• Build authentication UI</li>
              <li>• Create session management screens</li>
              <li>• Implement game entry forms</li>
            </ul>
          </div>
        </div>
      </div>
    </main>
  );
}
