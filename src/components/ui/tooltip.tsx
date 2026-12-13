"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { cn } from "@/lib/cn";

type TooltipSide = "top" | "bottom" | "right";
type TooltipTone = "default" | "error";

type Anchor = {
  left: number;
  top: number;
  side: TooltipSide;
  width: number;
  maxHeight: number;
};

const VIEWPORT_PADDING = 8;
const TOOLTIP_GAP = 6;
const MAX_TOOLTIP_HEIGHT = 320;
const HIDE_DELAY_MS = 120;

/**
 * 项目统一悬浮提示，替代浏览器原生 title 与原生校验气泡。
 * 通过 Portal + fixed 定位渲染，避免被卡片或滚动容器裁切。
 */
export function Tooltip({
  content,
  children,
  side = "top",
  align = "center",
  multiline = false,
  matchWidth = false,
  fitViewport = false,
  forceOpen = false,
  tone = "default",
  contentStyle,
  className,
}: {
  content: React.ReactNode;
  children: React.ReactNode;
  side?: TooltipSide;
  align?: "center" | "left";
  multiline?: boolean;
  matchWidth?: boolean;
  fitViewport?: boolean;
  forceOpen?: boolean;
  tone?: TooltipTone;
  contentStyle?: React.CSSProperties;
  className?: string;
}) {
  const [hovered, setHovered] = useState(false);
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const wrapperRef = useRef<HTMLSpanElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const hideTimerRef = useRef<number | null>(null);

  const computeAnchor = useCallback((): Anchor | null => {
    const rect = wrapperRef.current?.getBoundingClientRect();
    if (!rect) return null;

    const spaceAbove = rect.top - TOOLTIP_GAP - VIEWPORT_PADDING;
    const spaceBelow = window.innerHeight - rect.bottom - TOOLTIP_GAP - VIEWPORT_PADDING;
    const preferredSpace = side === "top" ? spaceAbove : spaceBelow;
    const alternateSpace = side === "top" ? spaceBelow : spaceAbove;
    const minimumPreferred = multiline ? 160 : 80;
    const resolvedSide: TooltipSide =
      side === "right" || preferredSpace >= minimumPreferred || alternateSpace <= preferredSpace
        ? side
        : side === "top"
          ? "bottom"
          : "top";

    const availableSpace =
      resolvedSide === "right"
        ? window.innerHeight - VIEWPORT_PADDING * 2
        : resolvedSide === "top"
          ? spaceAbove
          : spaceBelow;
    const maxHeight = Math.max(80, Math.min(MAX_TOOLTIP_HEIGHT, availableSpace));

    return {
      left:
        resolvedSide === "right"
          ? rect.right + 8
          : align === "left"
            ? matchWidth
              ? rect.left
              : rect.left + 8
            : rect.left + rect.width / 2,
      top:
        resolvedSide === "right"
          ? rect.top + rect.height / 2
          : resolvedSide === "top"
            ? rect.top - TOOLTIP_GAP
            : rect.bottom + TOOLTIP_GAP,
      side: resolvedSide,
      width: rect.width,
      maxHeight,
    };
  }, [side, align, matchWidth, multiline]);

  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const show = useCallback(() => {
    clearHideTimer();
    const next = computeAnchor();
    if (next) setAnchor(next);
    setHovered(true);
  }, [clearHideTimer, computeAnchor]);

  const scheduleHide = useCallback(() => {
    clearHideTimer();
    hideTimerRef.current = window.setTimeout(() => {
      setHovered(false);
      hideTimerRef.current = null;
    }, HIDE_DELAY_MS);
  }, [clearHideTimer]);

  const cancelHide = useCallback(() => {
    clearHideTimer();
    setHovered(true);
  }, [clearHideTimer]);

  useEffect(() => {
    if (!forceOpen) return;
    const timer = window.setTimeout(() => {
      const next = computeAnchor();
      if (next) setAnchor(next);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [forceOpen, computeAnchor]);

  useEffect(() => () => clearHideTimer(), [clearHideTimer]);

  const hasContent = content !== null && content !== undefined && content !== "";
  const open = hasContent && (forceOpen || hovered);

  useLayoutEffect(() => {
    if (!open || !anchor || !tooltipRef.current) return;
    const element = tooltipRef.current;
    element.style.left = `${anchor.left}px`;
    element.style.top = `${anchor.top}px`;
    if (matchWidth) {
      element.style.maxWidth = `${fitViewport ? window.innerWidth - 16 : anchor.width}px`;
    }

    const rect = element.getBoundingClientRect();
    if (anchor.side === "right") {
      let shiftY = 0;
      if (rect.top < 8) shiftY = 8 - rect.top;
      else if (rect.bottom > window.innerHeight - 8) {
        shiftY = window.innerHeight - 8 - rect.bottom;
      }
      if (shiftY !== 0) element.style.top = `${anchor.top + shiftY}px`;
      return;
    }

    let shift = 0;
    if (rect.left < 8) shift = 8 - rect.left;
    else if (rect.right > window.innerWidth - 8) {
      shift = window.innerWidth - 8 - rect.right;
    }
    if (shift !== 0) element.style.left = `${anchor.left + shift}px`;
  }, [open, anchor, content, matchWidth, fitViewport]);

  return (
    <span
      ref={wrapperRef}
      className={cn("relative inline-flex", className)}
      onMouseEnter={show}
      onMouseLeave={scheduleHide}
      onFocus={show}
      onBlur={scheduleHide}
    >
      {children}
      {open && anchor
        ? createPortal(
            <div
              ref={tooltipRef}
              role="tooltip"
              style={{
                position: "fixed",
                left: anchor.left,
                top: anchor.top,
                zIndex: 120,
                ...contentStyle,
                maxHeight: anchor.maxHeight,
                overflowY: "auto",
              }}
              onMouseEnter={cancelHide}
              onMouseLeave={scheduleHide}
              className={cn(
                "pointer-events-auto overscroll-contain rounded-md px-2 py-1 text-[11px] font-medium leading-snug shadow-lg",
                tone === "error"
                  ? "bg-red-600 text-white"
                  : "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900",
                anchor.side === "right"
                  ? "-translate-y-1/2"
                  : align === "left"
                    ? ""
                    : "-translate-x-1/2",
                anchor.side === "top" ? "-translate-y-full" : "",
                multiline
                  ? matchWidth
                    ? "w-max whitespace-normal break-words text-left"
                    : "w-max max-w-64 whitespace-normal break-words text-center"
                  : matchWidth
                    ? "w-max whitespace-nowrap"
                    : "w-max max-w-[calc(100vw-16px)] whitespace-nowrap",
              )}
            >
              {content}
            </div>,
            document.body,
          )
        : null}
    </span>
  );
}
