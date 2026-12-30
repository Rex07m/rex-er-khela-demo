import { ArrowLeft, ArrowRight, Gamepad2 } from "lucide-react";
import { INNER_PAGE_ORDER, PAGE_ROUTES, type PageKey } from "../lib/routes";

interface PageNavFooterProps {
  currentPage: PageKey;
  onNavigate: (page: PageKey) => void;
  onPlayClick: () => void;
}

/**
 * Dedicated multi-page Previous / Next bar rendered at the bottom of every category page.
 */
export function PageNavFooter({ currentPage, onNavigate, onPlayClick }: PageNavFooterProps) {
  const idx = INNER_PAGE_ORDER.indexOf(currentPage);
  if (idx === -1) return null;

  const prevKey: PageKey = idx > 0 ? INNER_PAGE_ORDER[idx - 1] : "start";
  const nextKey: PageKey | null =
    idx < INNER_PAGE_ORDER.length - 1 ? INNER_PAGE_ORDER[idx + 1] : null;

  const prevRoute = PAGE_ROUTES[prevKey];
  const nextRoute = nextKey ? PAGE_ROUTES[nextKey] : null;
  const activeRoute = PAGE_ROUTES[currentPage];

  return (
    <nav className="page-pager-wrap" aria-label="Page sequence navigation">
      <div className="container">
        <div className="glass-panel page-pager-bar">
          <button
            type="button"
            className="btn btn-glass page-pager-btn"
            onClick={() => onNavigate(prevKey)}
          >
            <ArrowLeft size={16} aria-hidden="true" />
            <span>{prevRoute.label}</span>
          </button>

          <div className="page-pager-status">
            <span className="page-pager-count">
              Page {idx + 1} / {INNER_PAGE_ORDER.length}
            </span>
            <strong>{activeRoute.label}</strong>
          </div>

          {nextRoute ? (
            <button
              type="button"
              className="btn btn-primary page-pager-btn"
              onClick={() => onNavigate(nextRoute.key)}
            >
              <span>Next: {nextRoute.label}</span>
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-play page-pager-btn"
              onClick={onPlayClick}
            >
              <Gamepad2 size={17} aria-hidden="true" />
              <span>Play 3D Arena</span>
            </button>
          )}
        </div>
      </div>
    </nav>
  );
}
