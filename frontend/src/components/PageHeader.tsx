import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

export interface Crumb {
  label: string;
  to?: string;
}

interface PageHeaderProps {
  title: string;
  description?: string;
  breadcrumbs?: Crumb[];
  actions?: ReactNode;
}

/**
 * The heading block and its action row.
 *
 * Both halves have to be able to give way. The actions row wraps because a
 * detail page passes it as many as seven buttons, and a row that cannot break
 * pushes the whole page sideways on a phone; the heading gets `min-width: 0` so
 * a long document number shrinks rather than doing the same.
 */
export const PageHeader = ({ title, description, breadcrumbs, actions }: PageHeaderProps) => (
  <div className="page-header d-flex flex-wrap align-items-start justify-content-between gap-3 mb-4">
    <div className="page-header__heading">
      {breadcrumbs && breadcrumbs.length > 0 && (
        <nav aria-label="Breadcrumb">
          <ol className="breadcrumb mb-1 small">
            {breadcrumbs.map((crumb, index) => {
              const isLast = index === breadcrumbs.length - 1;
              return (
                <li
                  key={`${crumb.label}-${index}`}
                  className={`breadcrumb-item${isLast ? ' active' : ''}`}
                  aria-current={isLast ? 'page' : undefined}
                >
                  {crumb.to && !isLast ? <Link to={crumb.to}>{crumb.label}</Link> : crumb.label}
                </li>
              );
            })}
          </ol>
        </nav>
      )}
      <h1 className="page-title">{title}</h1>
      {description && <p className="text-secondary mb-0 mt-1">{description}</p>}
    </div>
    {actions && (
      <div className="page-header__actions d-flex flex-wrap align-items-center gap-2">
        {actions}
      </div>
    )}
  </div>
);
