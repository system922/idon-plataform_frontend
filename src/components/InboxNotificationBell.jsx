import React, { useEffect, useRef, useState } from 'react';
import { Bell } from 'lucide-react';
import { useInbox } from '../hooks/useInbox';
import NotificationPopover from './NotificationPopover';

export default function InboxNotificationBell({ businessId }) {
  if (!businessId) return null;
  return <EnabledInboxNotificationBell businessId={businessId} />;
}

function EnabledInboxNotificationBell({ businessId }) {
  const { unreadCount } = useInbox(businessId);
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const handlePointerDown = event => {
      if (!containerRef.current?.contains(event.target)) setOpen(false);
    };
    const handleKeyDown = event => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div className="inbox-bell-container" ref={containerRef}>
      <button
        type="button"
        className="inbox-bell-button"
        aria-label={unreadCount ? `Notificaciones, ${unreadCount} sin leer` : 'Notificaciones'}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen(value => !value)}
      >
        <Bell size={20} strokeWidth={1.9} />
        {unreadCount > 0 && (
          <span className="inbox-badge">{unreadCount > 99 ? '99+' : unreadCount}</span>
        )}
      </button>
      {open && <NotificationPopover onClose={() => setOpen(false)} />}
    </div>
  );
}
