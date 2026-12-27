import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X, FileText, Image as ImageIcon, Music, Video as VideoIcon } from 'lucide-react';
import { InAppNotification } from '../hooks/useGlobalChat';
import { toastVariants } from '../utils/animations';
import { MovingBorderFrame } from './aceternity';

interface InAppNotificationToastProps {
  notification: InAppNotification | null;
  onDismiss: () => void;
  onOpenChat: () => void;
}

export const InAppNotificationToast: React.FC<InAppNotificationToastProps> = ({
  notification,
  onDismiss,
  onOpenChat,
}) => {
  useEffect(() => {
    if (!notification) return;
    const timer = window.setTimeout(onDismiss, 6000);
    return () => window.clearTimeout(timer);
  }, [notification?.id, onDismiss]);

  const renderAttachmentHint = () => {
    if (!notification?.attachment_type) return null;
    const type = notification.attachment_type.toLowerCase();
    if (type === 'image' || type === 'gif') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] text-[var(--muted-foreground)] font-medium">
          <ImageIcon className="w-3 h-3" /> Sent a photo
        </span>
      );
    }
    if (type === 'audio') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] text-[var(--muted-foreground)] font-medium">
          <Music className="w-3 h-3" /> Sent audio
        </span>
      );
    }
    if (type === 'video') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] text-[var(--muted-foreground)] font-medium">
          <VideoIcon className="w-3 h-3" /> Sent a video
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-[11px] text-[var(--muted-foreground)] font-medium">
        <FileText className="w-3 h-3" /> Sent a file
      </span>
    );
  };

  return (
    <AnimatePresence>
      {notification && (
        <motion.div
          key={notification.id}
          role="alert"
          variants={toastVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          whileHover={{ y: -2, scale: 1.01 }}
          className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] lg:bottom-6 left-1/2 -translate-x-1/2 z-[300] w-[calc(100vw-1.5rem)] max-w-sm"
        >
          <MovingBorderFrame
            duration={7}
            borderWidth={1}
            className="rounded-xl shadow-2xl"
            innerClassName="relative rounded-[11px] bg-[var(--background)] p-3 flex items-center justify-between gap-3 overflow-hidden"
          >
            <button
              type="button"
              onClick={() => {
                onOpenChat();
                onDismiss();
              }}
              className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
            >
              <div className="min-w-0 flex-1">
                <div className="text-xs sm:text-sm font-semibold text-[var(--foreground)] truncate">
                  {notification.sender_name}
                </div>
                {notification.content ? (
                  <div className="text-xs text-[var(--muted-foreground)] truncate mt-0.5">
                    {notification.content}
                  </div>
                ) : (
                  <div className="mt-0.5">{renderAttachmentHint()}</div>
                )}
              </div>
            </button>

            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss notification"
              className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-[var(--secondary)] text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>

            <motion.div
              initial={{ scaleX: 1 }}
              animate={{ scaleX: 0 }}
              transition={{ duration: 6, ease: 'linear' }}
              className="absolute bottom-0 inset-x-0 h-[2px] origin-left bg-[var(--brand-blue)] pointer-events-none"
            />
          </MovingBorderFrame>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
