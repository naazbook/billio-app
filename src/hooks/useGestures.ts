import { useRef, useState } from 'react';
import { triggerFeedback } from '@/lib/feedback';

const PULL_THRESHOLD = 62;
const DISMISS_THRESHOLD = 90;
const SWIPE_THRESHOLD = 72;

/**
 * Zero-lag pull-to-refresh gesture using GPU translate3d only.
 * Triggers only when the page is already scrolled to the very top.
 */
export function usePullToRefresh(onRefresh: () => Promise<void> | void) {
  const startY = useRef<number | null>(null);
  const startX = useRef<number | null>(null);
  const crossedThreshold = useRef(false);
  const [pullY, setPullY] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const onTouchStart = (e: React.TouchEvent) => {
    if (refreshing || window.scrollY > 2) return;
    startY.current = e.touches[0].clientY;
    startX.current = e.touches[0].clientX;
    crossedThreshold.current = false;
  };

  const onTouchMove = (e: React.TouchEvent) => {
    if (startY.current === null || startX.current === null || refreshing) return;
    const dy = e.touches[0].clientY - startY.current;
    const dx = Math.abs(e.touches[0].clientX - startX.current);
    // Yield to horizontal swipe when user is dragging left/right
    if (dx > Math.abs(dy) && pullY === 0) {
      startY.current = null;
      return;
    }
    if (dy <= 0) {
      setPullY(0);
      return;
    }
    const damped = Math.min(92, dy * 0.45);
    setPullY(damped);
    if (damped >= PULL_THRESHOLD && !crossedThreshold.current) {
      crossedThreshold.current = true;
      triggerFeedback('tap');
    }
  };

  const onTouchEnd = async () => {
    if (startY.current === null) return;
    startY.current = null;
    startX.current = null;
    if (pullY >= PULL_THRESHOLD && !refreshing) {
      setRefreshing(true);
      setPullY(44);
      try {
        await onRefresh();
      } finally {
        setRefreshing(false);
        setPullY(0);
      }
    } else {
      setPullY(0);
    }
  };

  return {
    pullY,
    refreshing,
    handlers: { onTouchStart, onTouchMove, onTouchEnd, onTouchCancel: onTouchEnd },
  };
}

/**
 * Lightweight swipe-down-to-dismiss gesture for modal sheets (Scan & Focus View).
 * Matches Figma MOVE_OUT BOTTOM prototype transition.
 */
export function useSwipeDownDismiss(onDismiss: () => void) {
  const startY = useRef<number | null>(null);
  const [dragY, setDragY] = useState(0);

  const onTouchStart = (e: React.TouchEvent) => {
    startY.current = e.touches[0].clientY;
  };

  const onTouchMove = (e: React.TouchEvent) => {
    if (startY.current === null) return;
    const dy = e.touches[0].clientY - startY.current;
    setDragY(dy > 0 ? Math.min(200, dy) : 0);
  };

  const onTouchEnd = () => {
    if (startY.current === null) return;
    startY.current = null;
    if (dragY >= DISMISS_THRESHOLD) {
      triggerFeedback('swipe');
      onDismiss();
    } else {
      setDragY(0);
    }
  };

  return {
    dragY,
    dragging: dragY > 0,
    handlers: { onTouchStart, onTouchMove, onTouchEnd, onTouchCancel: onTouchEnd },
  };
}

/**
 * Smooth horizontal left/right drag between primary app tabs with live GPU preview.
 * Safely ignores inputs, selects, buttons, and vertical scrolling.
 */
export function useSwipeTabs(onPrev?: () => void, onNext?: () => void) {
  const startX = useRef<number | null>(null);
  const startY = useRef<number | null>(null);
  const lockedAxis = useRef<'x' | 'y' | null>(null);
  const crossed = useRef(false);
  const [dragX, setDragX] = useState(0);

  const isInteractiveTarget = (target: EventTarget | null) => {
    if (!(target instanceof HTMLElement)) return false;
    return Boolean(target.closest('input, textarea, select, [data-no-swipe="true"]'));
  };

  const onTouchStart = (e: React.TouchEvent) => {
    if (isInteractiveTarget(e.target)) return;
    startX.current = e.touches[0].clientX;
    startY.current = e.touches[0].clientY;
    lockedAxis.current = null;
    crossed.current = false;
  };

  const onTouchMove = (e: React.TouchEvent) => {
    if (startX.current === null || startY.current === null) return;
    const dx = e.touches[0].clientX - startX.current;
    const dy = e.touches[0].clientY - startY.current;

    if (!lockedAxis.current) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      lockedAxis.current = Math.abs(dx) > Math.abs(dy) * 1.25 ? 'x' : 'y';
    }
    if (lockedAxis.current !== 'x') return;

    // Gentle edge resistance when no neighbor page exists in that direction
    const allowed = (dx > 0 && Boolean(onPrev)) || (dx < 0 && Boolean(onNext));
    const damped = allowed ? Math.max(-110, Math.min(110, dx * 0.48)) : dx * 0.14;
    setDragX(damped);

    if (allowed && Math.abs(damped) >= SWIPE_THRESHOLD * 0.55 && !crossed.current) {
      crossed.current = true;
      triggerFeedback('tap');
    }
  };

  const onTouchEnd = () => {
    if (startX.current === null) return;
    const finalX = dragX;
    startX.current = null;
    startY.current = null;
    lockedAxis.current = null;
    setDragX(0);

    if (finalX <= -SWIPE_THRESHOLD * 0.55 && onNext) {
      triggerFeedback('swipe');
      onNext();
    } else if (finalX >= SWIPE_THRESHOLD * 0.55 && onPrev) {
      triggerFeedback('swipe');
      onPrev();
    }
  };

  return {
    dragX,
    swiping: Math.abs(dragX) > 2,
    swipeStyle:
      Math.abs(dragX) > 0
        ? {
            transform: `translate3d(${dragX}px, 0, 0)`,
            opacity: Math.max(0.86, 1 - Math.abs(dragX) / 420),
          }
        : undefined,
    swipeHandlers: { onTouchStart, onTouchMove, onTouchEnd, onTouchCancel: onTouchEnd },
  };
}
