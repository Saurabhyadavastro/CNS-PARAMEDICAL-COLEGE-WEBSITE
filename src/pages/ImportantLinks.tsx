import React, { useState, useEffect } from 'react';
import { 
  ExternalLink, 
  AlertCircle, 
  RefreshCw, 
  Folder, 
  ArrowUpRight,
  Globe
} from 'lucide-react';
import { 
  fetchImportantLinks, 
  subscribeImportantLinksChange, 
  ImportantLinkItem 
} from '../lib/dataStore';
import { Section } from '../components/ui/Section';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Skeleton } from '../components/common/Skeleton';
import { SEO } from '../components/common/SEO';

export const ImportantLinks: React.FC = () => {
  const [links, setLinks] = useState<ImportantLinkItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadLinks = async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const data = await fetchImportantLinks(true); // active links only
      setLinks(data);
    } catch (err: any) {
      console.error('Error fetching important links:', err);
      setErrorMessage(err?.message || 'Could not load important links at this time.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadLinks();
    const unsubscribe = subscribeImportantLinksChange(() => {
      loadLinks();
    });
    return unsubscribe;
  }, []);

  // Group active links by category
  const linksByCategory = links.reduce<Record<string, ImportantLinkItem[]>>((acc, link) => {
    const cat = link.category?.trim() || 'General';
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(link);
    return acc;
  }, {});

  // Sort each category by display_order then title
  Object.keys(linksByCategory).forEach((cat) => {
    linksByCategory[cat].sort((a, b) => {
      if ((a.display_order ?? 0) !== (b.display_order ?? 0)) {
        return (a.display_order ?? 0) - (b.display_order ?? 0);
      }
      return a.title.localeCompare(b.title);
    });
  });

  const categories = Object.keys(linksByCategory).sort();

  return (
    <div className="flex flex-col">
      <SEO
        title="Important Links & Portals | C.N.S. Paramedical & Nursing College"
        description="Official quick links to Uttar Pradesh State Medical Faculty, nursing council portals, university examination websites, and government scholarship resources."
      />

      {/* Hero Banner */}
      <div className="bg-navy-dark text-white py-12 md:py-16 border-b-4 border-brand">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <Badge variant="accent" size="sm" className="mb-3">
              Institutional Resources
            </Badge>
            <h1 className="text-3xl md:text-5xl font-extrabold text-white tracking-tight mb-4">
              Important Links & Official Portals
            </h1>
            <p className="text-slate-300 text-base md:text-lg leading-relaxed">
              Direct access to regulatory medical faculties, online result portals, degree verification, government scholarship applications, and student academic services.
            </p>
          </div>
        </div>
      </div>

      <Section
        id="links-directory"
        badge="External Links"
        title="Verified Web Resources"
        bgVariant="surface"
      >
        {/* Error State */}
        {errorMessage && (
          <div className="mb-8 p-5 rounded-xl bg-status-error/10 border border-status-error/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-ink">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-status-error shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="font-bold text-sm text-status-error">Failed to load important links</p>
                <p className="text-xs text-ink-muted mt-0.5">{errorMessage}</p>
              </div>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={loadLinks}
              leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
            >
              Retry
            </Button>
          </div>
        )}

        {/* Loading Skeleton */}
        {isLoading && (
          <div className="space-y-8">
            <div className="space-y-4">
              <Skeleton variant="text" className="h-7 w-48" />
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                <Skeleton variant="card" className="h-40 w-full" />
                <Skeleton variant="card" className="h-40 w-full" />
                <Skeleton variant="card" className="h-40 w-full" />
              </div>
            </div>
            <div className="space-y-4">
              <Skeleton variant="text" className="h-7 w-48" />
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                <Skeleton variant="card" className="h-40 w-full" />
                <Skeleton variant="card" className="h-40 w-full" />
              </div>
            </div>
          </div>
        )}

        {/* Empty State */}
        {!isLoading && !errorMessage && links.length === 0 && (
          <Card variant="surface-light" padding="lg" className="text-center py-16 max-w-xl mx-auto border-border-subtle shadow-sm">
            <div className="w-16 h-16 rounded-full bg-brand-faint text-brand flex items-center justify-center mx-auto mb-4">
              <Globe className="w-8 h-8" aria-hidden="true" />
            </div>
            <h3 className="font-bold text-lg text-navy mb-2">No links added yet</h3>
            <p className="text-sm text-ink-muted leading-relaxed mb-6">
              Official portals and links will be published here shortly. Please check back soon or visit our Notice Board for immediate updates.
            </p>
            <Button
              variant="secondary"
              size="sm"
              onClick={loadLinks}
              leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
            >
              Check Again
            </Button>
          </Card>
        )}

        {/* Links Grouped by Category */}
        {!isLoading && !errorMessage && categories.length > 0 && (
          <div className="space-y-12">
            {categories.map((category) => {
              const categoryLinks = linksByCategory[category] || [];
              return (
                <div key={category} className="space-y-6">
                  {/* Category Title & Badge */}
                  <div className="flex items-center gap-3 pb-3 border-b-2 border-brand/20">
                    <div className="w-8 h-8 rounded-lg bg-brand-faint text-brand flex items-center justify-center shrink-0">
                      <Folder className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <div>
                      <h2 className="text-xl sm:text-2xl font-bold text-navy leading-tight">
                        {category}
                      </h2>
                      <span className="text-xs text-ink-muted">
                        {categoryLinks.length} {categoryLinks.length === 1 ? 'portal resource' : 'portal resources'}
                      </span>
                    </div>
                  </div>

                  {/* Cards Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {categoryLinks.map((item) => (
                      <a
                        key={item.id}
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group relative flex flex-col justify-between p-6 rounded-xl bg-surface border border-border-subtle hover:border-brand hover:shadow-card-hover transition-all duration-200 focus-ring"
                      >
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-3">
                            <h3 className="text-base sm:text-lg font-bold text-navy group-hover:text-brand transition-colors flex-1 leading-snug">
                              {item.title}
                            </h3>
                            <span className="p-2 rounded-lg bg-surface-light group-hover:bg-brand-faint text-ink-light group-hover:text-brand transition-colors shrink-0">
                              <ExternalLink className="w-4 h-4" aria-hidden="true" />
                              <span className="sr-only">opens in a new tab</span>
                            </span>
                          </div>

                          {item.description && (
                            <p className="text-xs sm:text-sm text-ink-muted leading-relaxed line-clamp-3">
                              {item.description}
                            </p>
                          )}
                        </div>

                        <div className="pt-4 mt-4 border-t border-border-subtle/60 flex items-center justify-between text-2xs sm:text-xs">
                          <span className="font-mono text-ink-light truncate max-w-[180px] group-hover:text-brand transition-colors">
                            {item.url.replace(/^https?:\/\//i, '').replace(/\/$/, '')}
                          </span>
                          <span className="inline-flex items-center gap-1 font-semibold text-brand group-hover:translate-x-1 transition-transform">
                            <span>Open Link</span>
                            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                          </span>
                        </div>
                      </a>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Section>
    </div>
  );
};