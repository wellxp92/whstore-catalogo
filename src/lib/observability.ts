export interface ClientTelemetryEvent {
  type: 'navigation' | 'api_timing' | 'web_vital' | 'error';
  name: string;
  durationMs?: number;
  status?: number;
  traceId?: string;
  timestamp: string;
}

const telemetryBuffer: ClientTelemetryEvent[] = [];

export function trackClientEvent(event: Omit<ClientTelemetryEvent, 'timestamp'>): void {
  const entry: ClientTelemetryEvent = {
    ...event,
    timestamp: new Date().toISOString(),
  };
  telemetryBuffer.unshift(entry);
  if (telemetryBuffer.length > 100) telemetryBuffer.length = 100;

  const otelUrl = (import.meta.env.VITE_OTEL_EXPORTER_URL || '').trim();
  if (otelUrl && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
    try {
      navigator.sendBeacon(otelUrl, JSON.stringify(entry));
    } catch {
      // Ignore beacon errors
    }
  }
}

export function initClientObservability(): void {
  if (typeof window === 'undefined') return;
  const w = window as unknown as { __wh_obs_initialized?: boolean };
  if (w.__wh_obs_initialized) return;
  w.__wh_obs_initialized = true;

  window.addEventListener('error', (ev) => {
    trackClientEvent({
      type: 'error',
      name: ev.message || 'Unhandled window error',
    });
  });

  window.addEventListener('unhandledrejection', (ev) => {
    trackClientEvent({
      type: 'error',
      name: ev.reason instanceof Error ? ev.reason.message : 'Unhandled promise rejection',
    });
  });

  if (typeof PerformanceObserver !== 'undefined') {
    try {
      const observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (entry.entryType === 'largest-contentful-paint' || entry.entryType === 'paint') {
            trackClientEvent({
              type: 'web_vital',
              name: entry.name || entry.entryType,
              durationMs: Number(entry.startTime.toFixed(1)),
            });
          }
        }
      });
      observer.observe({ entryTypes: ['paint'] });
    } catch {
      // Unsupported browser observer
    }
  }
}

export function getRecentClientTelemetry(): ClientTelemetryEvent[] {
  return telemetryBuffer;
}
