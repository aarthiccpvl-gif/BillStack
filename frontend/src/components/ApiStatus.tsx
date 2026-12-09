import { useHealth } from '@/hooks/useHealth';

const DB_LABELS: Record<string, string> = {
  up: 'database connected',
  down: 'database unreachable',
  not_configured: 'database not configured',
};

/**
 * Topbar connectivity indicator.
 *
 * Colour is never the only signal — the label always says what the state is. On
 * a phone the label is hidden *visually* rather than removed: the sentence was
 * eating 213px of a 375px topbar and crushing the search box to nothing, but it
 * is still announced, and the dot still carries the state to anyone looking.
 */
export const ApiStatus = () => {
  const { data, isLoading, isError } = useHealth();

  if (isLoading) {
    return (
      <span className="app-status" aria-live="polite" title="Checking API…">
        <span className="app-status__dot" />
        <span className="app-status__label">Checking API…</span>
      </span>
    );
  }

  if (isError || !data) {
    return (
      <span className="app-status" aria-live="polite" title="API unreachable">
        <span className="app-status__dot is-down" />
        <span className="app-status__label">API unreachable</span>
      </span>
    );
  }

  const tone = data.status === 'ok' ? 'is-up' : 'is-degraded';

  return (
    <span
      className="app-status"
      aria-live="polite"
      title={`v${data.version} · ${data.environment}`}
    >
      <span className={`app-status__dot ${tone}`} />
      <span className="app-status__label">
        API {data.status === 'ok' ? 'healthy' : 'degraded'}
        <span className="app-status__detail text-muted">
          {' '}
          · {DB_LABELS[data.checks.database] ?? data.checks.database}
        </span>
      </span>
    </span>
  );
};
