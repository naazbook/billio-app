import { useRef, useState } from 'react';
import { triggerHaptic } from '@/lib/platform';

const PULL_THRESHOLD = 62;
const DISMISS_THRESHOLD = 90;

/**
 * Zero-lag pull-to-refresh gesture using GPU translate3d only.
 * Triggers only when the page is already scrolled to the very top.
 */
export function usePullToRefresh(onRefresh: () => Promise<void> | void) {
  const startY = useRef<number | null>(null);
  const crossedThreshold = useRef(false);
  const [pullY, setPullY] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const onTouchStart = (e: React.TouchEvent) => {
    if (refreshing || window.scrollY > 2) return;
    startY.current = e.touches[0].clientY;
    crossedThreshold.current = false;
  };

  const onTouchMove = (e: React.TouchEvent) => {
    if (startY.current === null || refreshing) return;
    const dy = e.touches[0].clientY - startY.current;
    if (dy <= 0) {
      setPullY(0);
      return;
    }
    // Gentle resistance curve
    const damped = Math.min(92, dy * 0.45);
    setPullY(damped);
    if (damped >= PULL_THRESHOLD && !crossedThreshold.current) {
      crossedThreshold.current = true;
      triggerHaptic(10);
    }
  };

  const onTouchEnd = async () => {
    if (startY.current === null) return;
    startY.current = null;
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
      triggerHaptic(12);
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
