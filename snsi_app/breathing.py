"""Living 90 FPS Motion, Delta-Time Engine, and Breathing Rhythm Coordinator for SNSI Manager."""

from __future__ import annotations

import math
import time
from typing import Callable, Dict, List, Optional, Tuple

from .config import MOTION_60FPS, MOTION_90FPS, MOTION_INTERVAL_MS, MOTION_OFF


def hex_to_rgb(hex_color: str) -> Tuple[int, int, int]:
    """Convert a #RRGGBB string into an (R, G, B) tuple."""
    cleaned = hex_color.strip().lstrip("#")
    if len(cleaned) != 6:
        return (37, 99, 235)
    return (
        int(cleaned[0:2], 16),
        int(cleaned[2:4], 16),
        int(cleaned[4:6], 16),
    )


def rgb_to_hex(rgb: Tuple[float, float, float]) -> str:
    """Convert an (R, G, B) tuple into a #RRGGBB hex string."""
    r = max(0, min(255, int(round(rgb[0]))))
    g = max(0, min(255, int(round(rgb[1]))))
    b = max(0, min(255, int(round(rgb[2]))))
    return f"#{r:02x}{g:02x}{b:02x}"


def interpolate_hex(color_a: str, color_b: str, t: float) -> str:
    """Linearly interpolate between two #RRGGBB colors with factor t in [0.0, 1.0]."""
    clamped = max(0.0, min(1.0, t))
    ra, ga, ba = hex_to_rgb(color_a)
    rb, gb, bb = hex_to_rgb(color_b)
    return rgb_to_hex((
        ra + (rb - ra) * clamped,
        ga + (gb - ga) * clamped,
        ba + (bb - ba) * clamped,
    ))


def compute_breath_phase(elapsed_seconds: float, period_seconds: float = 7.0, offset: float = 0.0) -> float:
    """
    Compute a gentle, continuous sine-wave breathing phase in [0.0, 1.0].

    Uses (1 - cos(2*pi*t/T + offset)) / 2 so transitions start and peak smoothly
    with zero abrupt edges over a calm ~7.0 second cycle.
    """
    if period_seconds <= 0:
        return 0.5
    angle = (2.0 * math.pi * (elapsed_seconds / period_seconds)) + offset
    return 0.5 * (1.0 - math.cos(angle))


def resolve_interval_ms(motion_mode: str) -> int:
    """Return timer interval in ms for 90fps (~11ms), 60fps (~16ms), or off (0)."""
    return MOTION_INTERVAL_MS.get(motion_mode, MOTION_INTERVAL_MS[MOTION_90FPS])


class BreathingCoordinator:
    """
    Delta-time (`dt`) animation scheduler targeting 90 FPS (~11ms), 60 FPS (~16ms),
    or Animations Off, driving both lightweight ambient canvas backdrops and
    subtle breathing card/beacon callbacks without blocking the Tk UI thread.
    """

    def __init__(
        self,
        root_widget: object,
        period_seconds: float = 7.0,
        motion_mode: str = MOTION_90FPS,
    ) -> None:
        self._root = root_widget
        self._period_seconds = period_seconds
        self._motion_mode = motion_mode if motion_mode in MOTION_INTERVAL_MS else MOTION_90FPS
        self._interval_ms = resolve_interval_ms(self._motion_mode) or 11
        self._enabled = self._motion_mode != MOTION_OFF
        self._running = False
        self._paused_elapsed = 0.0
        self._start_time = time.perf_counter()
        self._last_tick = self._start_time
        self._last_widget_breath_emit = 0.0
        self._tick_after_id: Optional[str] = None
        self._scheduled_ids: List[str] = []
        # Widget breath subscribers (updated at ~20 Hz to keep widget.configure fast during typing/scrolling)
        self._subscribers: Dict[str, Tuple[Callable[[float], None], float]] = {}
        # High-cadence 90/60 FPS canvas backdrop frame subscribers: callback(dt, elapsed)
        self._frame_subscribers: Dict[str, Callable[[float, float], None]] = {}

    @property
    def enabled(self) -> bool:
        return self._enabled

    @property
    def motion_mode(self) -> str:
        return self._motion_mode

    @property
    def interval_ms(self) -> int:
        return self._interval_ms

    def register(self, key: str, callback: Callable[[float], None], phase_offset: float = 0.0) -> None:
        """Register a UI element callback receiving a [0.0, 1.0] breathing factor."""
        self._subscribers[key] = (callback, phase_offset)
        if not self._enabled:
            self._safe_invoke(callback, 0.35)

    def unregister(self, key: str) -> None:
        """Remove a subscriber callback safely (e.g., on view swap)."""
        self._subscribers.pop(key, None)

    def register_frame(self, key: str, callback: Callable[[float, float], None]) -> None:
        """Register a lightweight 90/60 FPS backdrop callback receiving (dt, elapsed)."""
        self._frame_subscribers[key] = callback
        if not self._enabled:
            self._safe_invoke_frame(callback, 0.0, self._paused_elapsed)

    def unregister_frame(self, key: str) -> None:
        """Remove a frame subscriber safely."""
        self._frame_subscribers.pop(key, None)

    def start(self) -> None:
        """Start the delta-time animation loop."""
        if self._running:
            return
        self._running = True
        now = time.perf_counter()
        self._start_time = now - self._paused_elapsed
        self._last_tick = now
        if self._enabled:
            self._schedule_next_tick()

    def set_motion_mode(self, mode: str) -> None:
        """Switch live between '90fps', '60fps', and 'off'."""
        norm = mode if mode in (MOTION_90FPS, MOTION_60FPS, MOTION_OFF) else MOTION_90FPS
        self._motion_mode = norm
        if norm == MOTION_OFF:
            self.set_enabled(False)
            return

        self._interval_ms = resolve_interval_ms(norm) or 11
        if not self._enabled:
            self.set_enabled(True)
        else:
            if self._tick_after_id is not None:
                self._cancel_after(self._tick_after_id)
                self._tick_after_id = None
            if self._running:
                self._schedule_next_tick()

    def set_enabled(self, enabled: bool) -> None:
        """Pause or resume ambient animations live."""
        if self._enabled == enabled:
            return
        self._enabled = enabled
        if not enabled:
            self._paused_elapsed = time.perf_counter() - self._start_time
            if self._tick_after_id is not None:
                self._cancel_after(self._tick_after_id)
                self._tick_after_id = None
            for callback, _ in list(self._subscribers.values()):
                self._safe_invoke(callback, 0.35)
            for fcb in list(self._frame_subscribers.values()):
                self._safe_invoke_frame(fcb, 0.0, self._paused_elapsed)
        else:
            if self._motion_mode == MOTION_OFF:
                self._motion_mode = MOTION_90FPS
                self._interval_ms = resolve_interval_ms(MOTION_90FPS)
            now = time.perf_counter()
            self._start_time = now - self._paused_elapsed
            self._last_tick = now
            if self._running and self._tick_after_id is None:
                self._schedule_next_tick()

    def schedule_once(self, delay_ms: int, callback: Callable[[], None]) -> Optional[str]:
        """Schedule a single UI callback tracked for clean cancellation on shutdown/logout."""
        if not self._root or not hasattr(self._root, "after"):
            return None
        try:
            after_id = self._root.after(delay_ms, lambda: self._run_once(callback))
            self._scheduled_ids.append(after_id)
            return after_id
        except Exception:
            return None

    def clear_view_callbacks(self) -> None:
        """Clear registered view subscribers and pending one-shot timers cleanly on logout/view switch."""
        for after_id in list(self._scheduled_ids):
            self._cancel_after(after_id)
        self._scheduled_ids.clear()
        self._subscribers.clear()
        self._frame_subscribers.clear()

    def stop_all(self) -> None:
        """Cancel all pending timers and clear subscribers safely before window exit."""
        self._running = False
        if self._tick_after_id is not None:
            self._cancel_after(self._tick_after_id)
            self._tick_after_id = None
        self.clear_view_callbacks()

    def _run_once(self, callback: Callable[[], None]) -> None:
        if not self._running:
            return
        try:
            callback()
        except Exception:
            pass

    def _schedule_next_tick(self) -> None:
        if not self._running or not self._enabled:
            return
        if not self._root or not hasattr(self._root, "after"):
            return
        try:
            self._tick_after_id = self._root.after(self._interval_ms, self._on_tick)
        except Exception:
            self._tick_after_id = None

    def _on_tick(self) -> None:
        self._tick_after_id = None
        if not self._running or not self._enabled:
            return

        now = time.perf_counter()
        dt = max(0.001, min(0.05, now - self._last_tick))
        self._last_tick = now
        elapsed = now - self._start_time

        # Full 90/60 FPS delta-time callbacks for lightweight canvas backdrop orbs/glows
        for fcb in list(self._frame_subscribers.values()):
            self._safe_invoke_frame(fcb, dt, elapsed)

        # Gentle breathing widget border/dot tint (~20 Hz max to avoid CustomTkinter configure overhead)
        if (now - self._last_widget_breath_emit) >= 0.05:
            self._last_widget_breath_emit = now
            for callback, offset in list(self._subscribers.values()):
                phase = compute_breath_phase(elapsed, self._period_seconds, offset)
                self._safe_invoke(callback, phase)

        self._schedule_next_tick()

    def _safe_invoke(self, callback: Callable[[float], None], phase: float) -> None:
        try:
            callback(phase)
        except Exception:
            pass

    def _safe_invoke_frame(self, callback: Callable[[float, float], None], dt: float, elapsed: float) -> None:
        try:
            callback(dt, elapsed)
        except Exception:
            pass

    def _cancel_after(self, after_id: str) -> None:
        if not self._root or not hasattr(self._root, "after_cancel"):
            return
        try:
            self._root.after_cancel(after_id)
        except Exception:
            pass
