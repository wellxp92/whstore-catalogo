import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export interface TelemetrySpan {
  traceId: string;
  spanId: string;
  name: string;
  method: string;
  path: string;
  statusCode: number;
  durationMs: number;
  timestamp: string;
}

const recentSpans: TelemetrySpan[] = [];
const MAX_RECENT_SPANS = 200;

export function observabilityMiddleware(req: Request, res: Response, next: NextFunction): void {
  const start = performance.now();
  const incomingTrace = typeof req.headers['x-trace-id'] === 'string' ? req.headers['x-trace-id'] : '';
  const traceId = /^[a-f0-9]{16,32}$/i.test(incomingTrace)
    ? incomingTrace
    : crypto.randomBytes(16).toString('hex');
  const spanId = crypto.randomBytes(8).toString('hex');

  res.setHeader('x-trace-id', traceId);
  res.setHeader('traceparent', `00-${traceId}-${spanId}-01`);

  res.on('finish', () => {
    if (!req.path.startsWith('/api/')) return;
    const durationMs = Number((performance.now() - start).toFixed(2));
    const span: TelemetrySpan = {
      traceId,
      spanId,
      name: `${req.method} ${req.path}`,
      method: req.method,
      path: req.path,
      statusCode: res.statusCode,
      durationMs,
      timestamp: new Date().toISOString(),
    };
    recentSpans.unshift(span);
    if (recentSpans.length > MAX_RECENT_SPANS) recentSpans.length = MAX_RECENT_SPANS;

    // Optional OTLP / Datadog / Sentry / NewRelic forwarders (active only when env keys are configured)
    void forwardExternalTelemetry(span);
  });

  next();
}

async function forwardExternalTelemetry(span: TelemetrySpan): Promise<void> {
  const otelUrl = (process.env.OTEL_EXPORTER_OTLP_ENDPOINT || '').trim();
  const ddKey = (process.env.DD_API_KEY || '').trim();
  const nrKey = (process.env.NEW_RELIC_LICENSE_KEY || '').trim();

  if (otelUrl) {
    fetch(`${otelUrl.replace(/\/$/, '')}/v1/traces`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        resourceSpans: [
          {
            resource: { attributes: [{ key: 'service.name', value: { stringValue: 'wh-store-api' } }] },
            scopeSpans: [
              {
                spans: [
                  {
                    traceId: span.traceId,
                    spanId: span.spanId,
                    name: span.name,
                    attributes: [
                      { key: 'http.method', value: { stringValue: span.method } },
                      { key: 'http.status_code', value: { intValue: span.statusCode } },
                      { key: 'http.duration_ms', value: { doubleValue: span.durationMs } },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      }),
    }).catch(() => {});
  }

  if (ddKey) {
    fetch('https://http-intake.logs.datadoghq.com/api/v2/logs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'DD-API-KEY': ddKey },
      body: JSON.stringify({ service: 'wh-store', ddsource: 'nodejs', message: span }),
    }).catch(() => {});
  }

  if (nrKey) {
    fetch('https://log-api.newrelic.com/log/v1', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Api-Key': nrKey },
      body: JSON.stringify({ service: 'wh-store', ...span }),
    }).catch(() => {});
  }
}

export function reportServerError(error: unknown, context: Record<string, unknown> = {}): void {
  const message = error instanceof Error ? error.message : String(error);
  const sentryDsn = (process.env.SENTRY_DSN || '').trim();
  if (sentryDsn) {
    try {
      const parsed = new URL(sentryDsn);
      const projectId = parsed.pathname.replace(/\//g, '');
      const publicKey = parsed.username;
      const storeUrl = `${parsed.protocol}//${parsed.host}/api/${projectId}/store/`;
      fetch(storeUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Sentry-Auth': `Sentry sentry_version=7, sentry_key=${publicKey}`,
        },
        body: JSON.stringify({
          platform: 'node',
          level: 'error',
          message,
          extra: context,
          timestamp: Math.floor(Date.now() / 1000),
        }),
      }).catch(() => {});
    } catch {
      // Ignore malformed DSN
    }
  }
}

export function getTelemetrySummary() {
  const count = recentSpans.length;
  const errors = recentSpans.filter((s) => s.statusCode >= 500).length;
  const avgMs =
    count > 0 ? Number((recentSpans.reduce((acc, s) => acc + s.durationMs, 0) / count).toFixed(2)) : 0;
  return {
    providers: {
      openTelemetry: Boolean(process.env.OTEL_EXPORTER_OTLP_ENDPOINT),
      sentry: Boolean(process.env.SENTRY_DSN),
      datadog: Boolean(process.env.DD_API_KEY),
      newRelic: Boolean(process.env.NEW_RELIC_LICENSE_KEY),
    },
    recentRequestsCount: count,
    serverErrorsCount: errors,
    avgLatencyMs: avgMs,
  };
}
