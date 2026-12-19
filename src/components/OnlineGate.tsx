import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, WifiOff } from 'lucide-react';

interface OnlineGateProps {
  children: React.ReactNode;
}

function isNativeCapacitorOrigin(): boolean {
  if (typeof window === 'undefined') return false;
  const proto = window.location.protocol;
  const host = window.location.hostname;
  return (
    proto === 'capacitor:' ||
    (host === 'localhost' && typeof (window as { Capacitor?: unknown }).Capacitor !== 'undefined')
  );
}

async function checkInternetReachability(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return false;
  }

  // Inside Capacitor APK/AAB, localhost serves local bundled files even offline.
  // Use a lightweight public 204 check in native builds.
  const url = isNativeCapacitorOrigin()
    ? `https://clients3.google.com/generate_204?t=${Date.now()}`
    : `${window.location.origin}/?online_check=${Date.now()}`;

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 5000);

  try {
    const response = await fetch(url, {
      method: isNativeCapacitorOrigin() ? 'GET' : 'HEAD',
      mode: isNativeCapacitorOrigin() ? 'no-cors' : 'same-origin',
      cache: 'no-store',
      signal: controller.signal,
    });
    return response.ok || response.type === 'opaque';
  } catch {
    return false;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export function OnlineGate({ children }: OnlineGateProps) {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [checking, setChecking] = useState<boolean>(false);

  const verifyConnection = useCallback(async () => {
    setChecking(true);
    const reachable = await checkInternetReachability();
    setIsOnline(reachable);
    setChecking(false);
  }, []);

  useEffect(() => {
    const handleOnline = () => {
      verifyConnection();
    };
    const handleOffline = () => {
      setIsOnline(false);
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        verifyConnection();
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisibility);

    // Run initial verification
    verifyConnection();

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [verifyConnection]);

  // While offline, re-check every 8 seconds automatically
  useEffect(() => {
    if (isOnline) return;
    const interval = window.setInterval(() => {
      if (navigator.onLine) {
        verifyConnection();
      }
    }, 8000);
    return () => window.clearInterval(interval);
  }, [isOnline, verifyConnection]);

  if (!isOnline) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-slate-50 px-4 py-10 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        <div className="flex w-full max-w-md flex-col items-center rounded-2xl border border-slate-200 bg-white px-8 py-10 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-red-400">
            <WifiOff className="h-8 w-8" strokeWidth={2} />
          </div>

          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Internet Connection Required
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            PixelPro requires an active internet connection to run. Please turn on your mobile data or Wi-Fi and try again.
          </p>

          <button
            type="button"
            onClick={verifyConnection}
            disabled={checking}
            className="mt-6 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition-opacity hover:opacity-95 disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`} />
            {checking ? 'Checking connection...' : 'Retry Connection'}
          </button>

          <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
            Waiting for network to resume automatically
          </p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
