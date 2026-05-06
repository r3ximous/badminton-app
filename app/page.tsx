'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/lib/supabase';
import { Trophy, Calendar, PlusCircle, User } from 'lucide-react';

export default function Home() {
  const [isOnline, setIsOnline] = useState(true);
  const [session, setSession] = useState<any>(null);

  useEffect(() => {
    // PWA registration
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(err => {
        console.error('Service Worker registration failed:', err);
      });
    }

    // Online/Offline status
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Auth status
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
    });

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      subscription.unsubscribe();
    };
  }, []);

  return (
    <main className="min-h-screen bg-gray-50 pb-20">
      {/* Header */}
      <div className="bg-white border-b px-4 py-4 flex items-center justify-between sticky top-0 z-10">
        <h1 className="text-xl font-bold text-blue-600 flex items-center gap-2">
          🏸 <span className="text-gray-900">Badminton</span>
        </h1>
        <div className="flex items-center gap-3">
          <Badge variant={isOnline ? "outline" : "destructive"} className={isOnline ? "border-green-200 bg-green-50 text-green-700" : ""}>
            {isOnline ? "Online" : "Offline"}
          </Badge>
          {session && (
            <Link href="/profile">
              <Button size="icon" variant="ghost" className="rounded-full">
                <User className="h-5 w-5" />
              </Button>
            </Link>
          )}
        </div>
      </div>

      <div className="container mx-auto px-4 py-6 max-w-md space-y-6">
        {session ? (
          <>
            {/* Welcome Section */}
            <div>
              <h2 className="text-2xl font-bold text-gray-900">Welcome back!</h2>
              <p className="text-gray-500">Ready for today's games?</p>
            </div>

            {/* Quick Actions */}
            <div className="grid grid-cols-2 gap-4">
              <Card className="hover:border-blue-200 transition-colors cursor-pointer">
                <CardContent className="p-4 flex flex-col items-center justify-center text-center space-y-2">
                  <div className="bg-blue-100 p-2 rounded-lg text-blue-600">
                    <Calendar className="h-6 w-6" />
                  </div>
                  <span className="text-sm font-semibold">Sessions</span>
                </CardContent>
              </Card>
              <Card className="hover:border-blue-200 transition-colors cursor-pointer">
                <CardContent className="p-4 flex flex-col items-center justify-center text-center space-y-2">
                  <div className="bg-yellow-100 p-2 rounded-lg text-yellow-600">
                    <Trophy className="h-6 w-6" />
                  </div>
                  <span className="text-sm font-semibold">Leaderboard</span>
                </CardContent>
              </Card>
            </div>

            {/* Recent Sessions Placeholder */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-lg">Recent Sessions</CardTitle>
                <CardDescription>Your latest court bookings</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="text-center py-8 text-gray-400">
                  <p className="text-sm">No sessions found</p>
                  <Button variant="link" className="text-blue-600 mt-2">Start a new session</Button>
                </div>
              </CardContent>
            </Card>
          </>
        ) : (
          <div className="text-center space-y-6 py-12">
            <div className="bg-blue-600 w-20 h-20 rounded-2xl flex items-center justify-center mx-auto shadow-lg shadow-blue-200">
              <span className="text-4xl">🏸</span>
            </div>
            <div className="space-y-2">
              <h2 className="text-3xl font-bold text-gray-900">Track Your Games</h2>
              <p className="text-gray-500 max-w-xs mx-auto">
                The ultimate companion for your badminton group. Track scores, sessions, and climb the ranks.
              </p>
            </div>
            <Link href="/login" className="block w-full">
              <Button className="w-full bg-blue-600 hover:bg-blue-700 h-12 text-lg">
                Get Started
              </Button>
            </Link>
          </div>
        )}
      </div>

      {/* Bottom Nav Placeholder for logged in users */}
      {session && (
        <div className="fixed bottom-0 left-0 right-0 bg-white border-t px-6 py-3 flex justify-between items-center max-w-md mx-auto shadow-lg">
          <Button variant="ghost" size="sm" className="flex flex-col gap-1 h-auto text-blue-600">
            <Calendar className="h-5 w-5" />
            <span className="text-[10px]">Sessions</span>
          </Button>
          <div className="relative -top-6">
            <Button className="rounded-full h-12 w-12 bg-blue-600 shadow-lg shadow-blue-200">
              <PlusCircle className="h-6 w-6" />
            </Button>
          </div>
          <Button variant="ghost" size="sm" className="flex flex-col gap-1 h-auto text-gray-500">
            <Trophy className="h-5 w-5" />
            <span className="text-[10px]">Leaderboard</span>
          </Button>
        </div>
      )}
    </main>
  );
}
