import React, { useEffect, useState } from 'react';
import { Bell, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  getNotificationPermission,
  isIosSafariNotStandalone,
  isPushSupported,
  subscribeToDeviceNotifications,
} from '../lib/pushNotifications';

export function DeviceNotificationPrompt() {
  const { user } = useAuth();
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [iosTipOnly, setIosTipOnly] = useState(false);

  useEffect(() => {
    if (!user) {
      setVisible(false);
      return;
    }
    const dismissKey = `inkpress_notif_prompt_dismissed_${user.id}`;
    try {
      if (localStorage.getItem(dismissKey) === '1') {
        setVisible(false);
        return;
      }
    } catch {
      // Ignore storage errors
    }

    if (isIosSafariNotStandalone()) {
      setIosTipOnly(true);
      setVisible(true);
      return;
    }

    if (!isPushSupported()) {
      setVisible(false);
      return;
    }

    const perm = getNotificationPermission();
    setIosTipOnly(false);
    setVisible(perm === 'default');
  }, [user]);

  if (!user || (!visible && !successMsg)) return null;

  const dismiss = () => {
    try {
      localStorage.setItem(`inkpress_notif_prompt_dismissed_${user.id}`, '1');
    } catch {
      // Ignore storage errors
    }
    setVisible(false);
    setSuccessMsg('');
    setError('');
  };

  const handleEnable = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await subscribeToDeviceNotifications();
      if (res.ok) {
        setVisible(false);
        setSuccessMsg('Device alerts turned on. You will be notified when someone publishes a new article.');
        window.setTimeout(() => setSuccessMsg(''), 5000);
      } else {
        setError(res.error || 'Could not enable notifications on this device.');
        if (res.permission === 'denied') {
          try {
            localStorage.setItem(`inkpress_notif_prompt_dismissed_${user.id}`, '1');
          } catch {
            // Ignore
          }
        }
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="region"
      aria-label="New post device notifications"
      className="border-b border-line bg-soft/90 no-print"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-8 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-start sm:items-center gap-2.5 min-w-0">
          <Bell className="w-4 h-4 text-accent shrink-0 mt-0.5 sm:mt-0" />
          <div className="min-w-0">
            {successMsg ? (
              <p className="text-xs sm:text-sm text-ink">{successMsg}</p>
            ) : iosTipOnly ? (
              <p className="text-xs sm:text-sm text-ink-body">
                Want new post alerts on iPhone or iPad? Tap <strong>Share</strong> → <strong>Add to Home Screen</strong>, then turn on alerts under Notifications.
              </p>
            ) : (
              <p className="text-xs sm:text-sm text-ink-body">
                Get alerts on this phone or laptop whenever someone posts a new article.
              </p>
            )}
            {error && <p className="mt-0.5 text-xs text-red-700 dark:text-red-400">{error}</p>}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
          {!successMsg && !iosTipOnly && (
            <button
              type="button"
              disabled={busy}
              onClick={handleEnable}
              className="px-3.5 py-1.5 rounded-md bg-accent text-accent-fg text-xs font-medium hover:opacity-90 disabled:opacity-60 transition-opacity whitespace-nowrap"
            >
              {busy ? 'Enabling...' : 'Enable Notifications'}
            </button>
          )}
          <button
            type="button"
            onClick={dismiss}
            aria-label="Dismiss notification prompt"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs text-ink-muted hover:text-ink hover:bg-hover transition-colors whitespace-nowrap"
          >
            {!successMsg && <span>Not now</span>}
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
