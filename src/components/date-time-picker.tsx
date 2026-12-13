"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarIcon, ChevronLeftIcon, ChevronRightIcon } from "@/components/icons";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

export function formatDateDisplay(date: Date): string {
  return `${SHORT_MONTHS[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
}

export function parseEventDateTime(raw: string): {
  dateStr: string;
  hour: string;
  minute: string;
  period: "AM" | "PM";
} {
  if (!raw) return { dateStr: "", hour: "", minute: "", period: "AM" };
  const [datePart, timePart] = raw.split("·").map((s) => s.trim());
  if (!timePart) {
    return { dateStr: datePart ?? "", hour: "", minute: "", period: "AM" };
  }
  const match = timePart.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) {
    return { dateStr: datePart ?? raw, hour: "", minute: "", period: "AM" };
  }
  return {
    dateStr: datePart ?? "",
    hour: match[1].padStart(2, "0"),
    minute: match[2],
    period: match[3].toUpperCase() === "PM" ? "PM" : "AM",
  };
}

export function formatEventDateTime(
  dateStr: string,
  hour: string,
  minute: string,
  period: "AM" | "PM",
): string {
  const cleanDate = dateStr.trim();
  const h = hour.trim();
  const m = minute.trim();
  if (!cleanDate && !h) return "";
  if (h) {
    const hh = h.padStart(2, "0");
    const mm = (m || "00").padStart(2, "0");
    return cleanDate ? `${cleanDate} · ${hh}:${mm} ${period}` : `${hh}:${mm} ${period}`;
  }
  return cleanDate;
}

export function CalendarDateInput({
  id,
  value,
  onChange,
  placeholder = "Select date",
}: {
  id?: string;
  value: string;
  onChange: (nextDateStr: string) => void;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const parsedInitial = value ? new Date(value) : null;
  const validInitial = parsedInitial && !Number.isNaN(parsedInitial.getTime()) ? parsedInitial : null;

  const [viewYear, setViewYear] = useState(() => validInitial?.getFullYear() ?? new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState(() => validInitial?.getMonth() ?? new Date().getMonth());

  function updatePosition() {
    if (!buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    const popoverWidth = 264;
    const popoverHeight = 310;
    const left = Math.min(
      Math.max(8, rect.left),
      Math.max(8, window.innerWidth - popoverWidth - 8),
    );
    const spaceBelow = window.innerHeight - rect.bottom;
    const top =
      spaceBelow >= popoverHeight + 8 || rect.top < popoverHeight + 8
        ? Math.min(rect.bottom + 6, window.innerHeight - popoverHeight - 8)
        : Math.max(8, rect.top - popoverHeight - 6);
    setCoords({ top, left });
  }

  useEffect(() => {
    if (!open) return;
    updatePosition();
    function onDocClick(e: MouseEvent) {
      const target = e.target as Node;
      if (
        buttonRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const firstDayOfMonth = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

  function prevMonth() {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function nextMonth() {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  function selectDay(day: number) {
    const selected = new Date(viewYear, viewMonth, day);
    onChange(formatDateDisplay(selected));
    setOpen(false);
  }

  const cells: (number | null)[] = [
    ...Array.from({ length: firstDayOfMonth }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  const popover = open
    ? createPortal(
        <div
          ref={popoverRef}
          style={{ top: coords.top, left: coords.left }}
          className="fixed z-[120] w-[264px] rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl p-3"
        >
          <div className="flex items-center justify-between mb-2">
            <button
              type="button"
              onClick={prevMonth}
              aria-label="Previous month"
              className="w-7 h-7 rounded flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              <ChevronLeftIcon className="w-4 h-4" />
            </button>
            <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              {MONTHS[viewMonth]} {viewYear}
            </span>
            <button
              type="button"
              onClick={nextMonth}
              aria-label="Next month"
              className="w-7 h-7 rounded flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              <ChevronRightIcon className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-0.5 text-center mb-1">
            {WEEKDAYS.map((wd) => (
              <span key={wd} className="text-[11px] font-medium text-zinc-400 py-1">
                {wd}
              </span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-0.5 text-center">
            {cells.map((day, i) => {
              if (!day) return <span key={`empty-${i}`} />;
              const candidateStr = formatDateDisplay(new Date(viewYear, viewMonth, day));
              const isSelected = value === candidateStr;
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => selectDay(day)}
                  className={`h-7 w-full rounded text-xs tabular-nums transition-colors ${
                    isSelected
                      ? "bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-semibold"
                      : "text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>

          {value && (
            <div className="mt-2 pt-2 border-t border-zinc-100 dark:border-zinc-800 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  onChange("");
                  setOpen(false);
                }}
                className="text-[11px] font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
              >
                Clear date
              </button>
            </div>
          )}
        </div>,
        document.body,
      )
    : null;

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        id={id}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="w-full h-9 rounded-md bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3 text-left text-sm flex items-center justify-between gap-2 hover:border-zinc-400 dark:hover:border-zinc-600 focus:border-zinc-900 dark:focus:border-zinc-100 focus:outline-none"
      >
        <span className={value ? "text-zinc-900 dark:text-zinc-100 tabular-nums" : "text-zinc-400"}>
          {value || placeholder}
        </span>
        <CalendarIcon className="w-4 h-4 text-zinc-400 shrink-0" />
      </button>
      {popover}
    </div>
  );
}
