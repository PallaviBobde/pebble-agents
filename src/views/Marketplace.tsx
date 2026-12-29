import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { PageBody, PageHeader } from "@/components/Page";
import { chatPath } from "@/lib/ui/destinations";
import { Avatar, Button, Card, EmptyState } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { marketplaceCatalog } from "@/lib/packs/seed";
import { useGaps } from "@/stores/gaps";
import { usePublished } from "@/stores/published";
import type { MarketplaceListing } from "@/types/domain";
import { Buddy } from "@/components/BotFace";

export function MarketplaceView() {
  const baseCatalog = useMemo(() => marketplaceCatalog(), []);
  const publishedListings = usePublished((s) => s.listings);
  const catalog = useMemo(() => [...publishedListings, ...baseCatalog], [publishedListings, baseCatalog]);
  const gaps = useGaps((s) => s.gaps);
  const installListing = useGaps((s) => s.installListing);
  const navigate = useNavigate();
  const [cat, setCat] = useState<string>("All");
  const [q, setQ] = useState("");

  const categories = ["All", ...Array.from(new Set(catalog.map((l) => l.category)))];
  const installedBySlug = new Map(gaps.map((g) => [g.slug, g]));
  const filtered = catalog.filter((l) => {
    if (cat !== "All" && l.category !== cat) return false;
    const hay = (l.gap.name + l.gap.description + l.gap.tags.join(" ")).toLowerCase();
    return hay.includes(q.toLowerCase());
  });

  const install = (l: MarketplaceListing) => {
    const g = installListing(l);
    navigate(chatPath(g));
  };

  return (
    <div>
      <PageHeader title="Explore" subtitle="Find an assistant by what you want to do." />
      <PageBody className="space-y-5">
        <div className="space-y-3">
          <div className="relative max-w-md">
            <Icon name="search" size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
            <input
              type="search"
              className="input pl-9"
              aria-label="Search assistants"
              autoComplete="off"
              placeholder="What do you need help with?"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <div role="group" aria-label="Category" className="flex flex-wrap gap-1.5">
            {categories.map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={cat === c}
                onClick={() => setCat(c)}
                className="h-8 rounded-full border border-border px-3 text-[13px] text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink aria-pressed:border-transparent aria-pressed:bg-ink aria-pressed:font-medium aria-pressed:text-bg"
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <Card className="p-0">
            <EmptyState icon="store" title="No assistants match" body="Try a different search or category." />
          </Card>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,16rem),1fr))] gap-3">
            {filtered.map((l) => {
              const installed = installedBySlug.get(l.gap.slug);
              return (
                <Card key={l.gap.slug} className="flex flex-col p-4">
                  <div className="portrait-stage mb-3 flex h-24 items-end justify-center rounded-xl px-2 pb-1">
                    {l.gap.agents.slice(0, 5).map((a) => (
                      <Buddy key={a.id} name={a.name} className="-mx-2 h-20 w-16" />
                    ))}
                    {!l.gap.agents.length && <Avatar name={l.gap.name} tint={l.gap.color} size={48} />}
                  </div>
                  <h3 className="text-sm font-semibold">{l.gap.name}</h3>
                  {l.gap.agents.length > 1 && (
                    <p className="mt-0.5 text-xs text-ink-3">Group chat · {l.gap.agents.length} teammates</p>
                  )}
                  <p
                    className="mt-2 line-clamp-2 flex-1 text-[13px] leading-relaxed text-ink-2"
                    title={l.gap.description}
                  >
                    {l.gap.description}
                  </p>
                  <div className="mt-3">
                    {installed ? (
                      <Button className="w-full" icon="message" onClick={() => navigate(chatPath(installed))}>
                        Open chat
                      </Button>
                    ) : (
                      <Button className="w-full" icon="message" onClick={() => install(l)}>
                        Start chatting
                      </Button>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </PageBody>
    </div>
  );
}
