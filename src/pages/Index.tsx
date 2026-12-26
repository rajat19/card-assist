import { lazy, Suspense, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Navigation from '@/components/Navigation';
import SearchCards, { AiSearchResult } from '@/components/SearchCards';
import CreditCardItem from '@/components/CreditCardItem';
import CardFiltersPanel, { CardFilters } from '@/components/CardFilters';
import QuickFilterBar from '@/components/QuickFilterBar';
import SpendProfilePanel from '@/components/SpendProfilePanel';
import heroImage from '@/assets/hero-credit-cards.jpg';
import { Filter, TrendingUp, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { readStoredProfile, useSpendProfile } from '@/hooks/use-spend-profile';
import { estimateNetValue, hasSpend, type NetValueEstimate } from '@/lib/netValue';
import { headlineRate } from '@/lib/rewardValue';
import { scoreCard } from '@/lib/cardScore';
import { feeAmount, feeCeilings } from '@/lib/fees';
import { bestForByCard } from '@/lib/bestFor';
import { matchesQuickFilters, type QuickFilterKey } from '@/lib/quickFilters';
import { keywordSearchResult } from '@/lib/cardSearch';
import { parseListParams, writeListParams, type ListSortKey, type ListState } from '@/lib/listParams';
import type { CreditCard } from '@/types/creditcard';

const SORT_OPTIONS = [
  { value: 'score', label: 'Best overall (score)' },
  { value: 'netValue', label: 'Best value for my spending' },
  { value: 'rate', label: 'Highest reward rate' },
  { value: 'annualFeeAsc', label: 'Lowest annual fee' },
  { value: 'name', label: 'Name (A–Z)' },
] as const;

type SortKey = ListSortKey;

const PAGE_SIZE = 24;

const CardBrowser = ({ cards, pendingCount }: { cards: CreditCard[]; pendingCount: number }) => {

  // Search, sort and filters live in the query string (lib/listParams), so a
  // filtered view can be shared and the back button steps through it.
  const [params, setParams] = useSearchParams();
  const ceilings = useMemo(() => feeCeilings(cards), [cards]);
  const listState = useMemo(() => parseListParams(params, ceilings), [params, ceilings]);
  const { q: query, filters, quick } = listState;
  /** Push a new list state; `replace` for changes that shouldn't each get a history entry. */
  const updateList = (patch: Partial<ListState>, replace = false) => {
    const next = writeListParams({ ...listState, ...patch }, ceilings);
    if (next.toString() !== params.toString()) setParams(next, { replace });
  };

  // A returning visitor with a saved spend profile wants their ranking back.
  const [defaultSort] = useState<ListSortKey>(() => (hasSpend(readStoredProfile()) ? 'netValue' : 'score'));
  const sort: SortKey = listState.sort ?? defaultSort;
  const setSort = (next: SortKey, replace = false) => updateList({ sort: next }, replace);

  // An AI ranking can't be rebuilt from the URL (it costs a Gemini call and
  // varies), so it is kept while `?q=` still matches; otherwise — a shared link,
  // the back button — the query re-runs as a keyword search.
  const [aiResult, setAiResult] = useState<AiSearchResult | null>(null);
  const searchResult = useMemo(
    () => (!query ? null : aiResult?.query === query ? aiResult : keywordSearchResult(query, cards)),
    [query, aiResult, cards],
  );

  const { profile, setCategory, setProfile, reset } = useSpendProfile();
  const profileActive = hasSpend(profile);

  // Dragging a fee slider would otherwise push one history entry per step.
  const setFilters = (next: CardFilters) => {
    const rangesOnly = next.banks === filters.banks && next.cardTypes === filters.cardTypes
      && next.benefitCategories === filters.benefitCategories;
    updateList({ filters: next }, rangesOnly);
  };
  const setQuick = (next: QuickFilterKey[]) => updateList({ quick: next });

  // Ranked across the whole catalogue, so a label doesn't shift as filters change.
  const bestFor = useMemo(() => bestForByCard(cards), [cards]);

  // Base list: either AI results or all cards
  const baseCards = searchResult ? searchResult.cards : cards;

  // Apply sidebar filters on top
  const filteredCards = useMemo(() => {
    return baseCards.filter(card => {
      if (!matchesQuickFilters(card, quick)) return false;
      if (filters.banks.length > 0 && !filters.banks.includes(card.bankName)) return false;
      if (filters.cardTypes.length > 0 && !filters.cardTypes.includes(card.cardType)) return false;
      const joiningFee = feeAmount(card.feesAndCharges.joining);
      if (joiningFee < filters.joiningFeeRange[0] || joiningFee > filters.joiningFeeRange[1]) return false;
      const annualFee = feeAmount(card.feesAndCharges.annual);
      if (annualFee < filters.annualFeeRange[0] || annualFee > filters.annualFeeRange[1]) return false;
      if (filters.benefitCategories.length > 0) {
        const cardCategories = card.benefits.map(b => b.category);
        if (!filters.benefitCategories.some(cat => cardCategories.includes(cat))) return false;
      }
      return true;
    });
  }, [baseCards, filters, quick]);

  /** Net-value estimate per card, only meaningful once a spend profile exists. */
  const netValueByName = useMemo(() => {
    if (!profileActive) return new Map<string, NetValueEstimate>();
    return new Map(filteredCards.map(card => [card.name, estimateNetValue(card, profile)]));
  }, [filteredCards, profile, profileActive]);

  // An AI/keyword search already returns a ranking, so leave it alone unless the
  // visitor picks a sort explicitly.
  const effectiveSort: SortKey = searchResult && sort === 'score' ? 'relevance' : sort;

  const sortedCards = useMemo(() => {
    const list = [...filteredCards];
    switch (effectiveSort) {
      case 'relevance':
        return list;
      case 'netValue':
        if (!profileActive) return list.sort((a, b) => a.name.localeCompare(b.name));
        return list.sort(
          (a, b) =>
            (netValueByName.get(b.name)?.netAnnualValueInr ?? 0) -
            (netValueByName.get(a.name)?.netAnnualValueInr ?? 0),
        );
      case 'score': {
        const scores = new Map(list.map(c => [c.name, scoreCard(c).total]));
        return list.sort((a, b) => (scores.get(b.name) ?? 0) - (scores.get(a.name) ?? 0) || a.name.localeCompare(b.name));
      }
      case 'rate':
        return list.sort((a, b) => (headlineRate(b)?.ratePct ?? 0) - (headlineRate(a)?.ratePct ?? 0));
      case 'annualFeeAsc':
        return list.sort(
          (a, b) => feeAmount(a.feesAndCharges.annual) - feeAmount(b.feesAndCharges.annual),
        );
      default:
        return list.sort((a, b) => a.name.localeCompare(b.name));
    }
  }, [filteredCards, effectiveSort, netValueByName, profileActive]);

  // Back to the first page whenever filters, search or sort produce a new list.
  // (Adjusting state during render avoids a frame showing the old page count.)
  const [page, setPage] = useState({ list: sortedCards, count: PAGE_SIZE });
  if (page.list !== sortedCards) setPage({ list: sortedCards, count: PAGE_SIZE });
  const visibleCards = sortedCards.slice(0, page.count);

  const handleSearchResults = (result: AiSearchResult) => {
    setAiResult(result);
    updateList({ q: result.query });
  };

  const handleClearSearch = () => {
    setAiResult(null);
    updateList({ q: '' });
  };

  const handleProfileChange = (next: Parameters<typeof setProfile>[0]) => {
    setProfile(next);
    // Entering spends is an implicit request to rank by what they're worth.
    if (hasSpend(next)) setSort('netValue', true);
  };

  const sidebar = (
    <>
      <SpendProfilePanel
        profile={profile}
        onCategoryChange={(category, amount) => {
          setCategory(category, amount);
          if (amount > 0) setSort('netValue', true);
        }}
        onProfileChange={handleProfileChange}
        onReset={() => {
          reset();
          setSort('score', true);
        }}
      />
      <CardFiltersPanel
        filters={filters}
        onFiltersChange={setFilters}
        totalCards={baseCards.length}
        filteredCount={filteredCards.length}
        allCards={cards}
      />
    </>
  );

  return (
    <>
        {/* Compact Hero Banner */}
        <div className="mb-6 relative">
          <div className="relative overflow-hidden rounded-2xl bg-gradient-financial">
            <img
              src={heroImage}
              alt="Credit Cards"
              className="w-full h-32 md:h-36 object-cover opacity-20"
            />
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="text-center text-white">
                <h1 className="text-2xl md:text-3xl font-bold mb-1">
                  Find Your Perfect Credit Card
                </h1>
                <p className="text-sm md:text-base text-white/90 max-w-xl">
                  Compare benefits across {cards.length} credit cards and discover which one gives you the best rewards
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* AI-Powered Search - Mobile only (full width) */}
        <div className="mb-4 lg:hidden">
          <SearchCards
            cards={cards}
            query={query}
            onSearchResults={handleSearchResults}
            onClearSearch={handleClearSearch}
            hasActiveSearch={!!searchResult}
          />
        </div>

        {/* AI Results Banner */}
        {searchResult && (
          <div className="mb-4 flex items-center justify-between bg-muted/50 rounded-lg px-4 py-3 border border-border/50">
            <div className="flex items-center gap-2 min-w-0">
              <TrendingUp className="h-4 w-4 text-financial-blue shrink-0" />
              <div className="min-w-0">
                <span className="text-sm font-semibold text-foreground">
                  {searchResult.isAiPowered ? `Best Cards for "${searchResult.displayQuery}"` : `Results for "${searchResult.displayQuery}"`}
                </span>
                {searchResult.reasoning && (
                  <p className="text-xs text-muted-foreground mt-0.5 truncate">{searchResult.reasoning}</p>
                )}
              </div>
            </div>
            <Button variant="ghost" size="sm" onClick={handleClearSearch} className="shrink-0 ml-2">
              <X className="h-4 w-4 mr-1" />
              Clear
            </Button>
          </div>
        )}

        {/* Header */}
        <div className="mb-3">
            <h2 className="text-xl font-bold text-foreground">
              {searchResult ? `${sortedCards.length} Result${sortedCards.length !== 1 ? 's' : ''}` : 'All Credit Cards'}
            </h2>
            <p className="text-sm text-muted-foreground">
              {searchResult
                ? `${searchResult.isAiPowered ? 'AI-ranked' : 'Keyword search'} results${filters.banks.length || filters.cardTypes.length || quick.length ? ', filtered' : ''}`
                : sortedCards.length === cards.length
                  ? `Browse all ${cards.length} available credit cards`
                  : `Showing ${sortedCards.length} of ${cards.length} credit cards`
              }
            </p>
        </div>

        {/* Quick filters + sort + mobile filter toggle */}
        <div className="flex items-start justify-between gap-3 mb-6 flex-wrap">
          {/* Below the sort control on phones, beside it from sm up. */}
          <div className="order-last w-full sm:order-none sm:w-auto sm:flex-1 min-w-0">
            <QuickFilterBar
              quick={quick}
              onQuickChange={setQuick}
              filters={filters}
              onFiltersChange={setFilters}
              ceilings={ceilings}
            />
          </div>

          <div className="flex items-center gap-2">
            <Select value={effectiveSort} onValueChange={(value) => setSort(value as SortKey)}>
              <SelectTrigger className="w-[210px] h-9 text-sm" aria-label="Sort cards">
                <SelectValue placeholder="Sort" />
              </SelectTrigger>
              <SelectContent>
                {searchResult && <SelectItem value="relevance">Search relevance</SelectItem>}
                {SORT_OPTIONS.map(option => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* Mobile filter toggle */}
            <Sheet>
              <SheetTrigger asChild>
                <Button variant="outline" className="lg:hidden flex items-center gap-2">
                  <Filter className="h-4 w-4" />
                  Filters
                </Button>
              </SheetTrigger>
              <SheetContent side="right" className="w-[85vw] sm:w-[350px] overflow-y-auto p-4 sm:p-6">
                <SheetHeader className="mb-4 text-left">
                  <SheetTitle>Refine</SheetTitle>
                </SheetHeader>
                <div className="space-y-4">{sidebar}</div>
              </SheetContent>
            </Sheet>
          </div>
        </div>

        {effectiveSort === 'netValue' && !profileActive && (
          <p className="mb-4 text-sm text-muted-foreground">
            Add your monthly spends to rank by estimated net value.
          </p>
        )}

        {/* Sidebar + Grid */}
        <div className="flex gap-8">
          {/* Desktop sidebar: search + filters, sticky */}
          <aside className="hidden lg:block w-72 shrink-0">
            <div className="sticky top-[72px] max-h-[calc(100vh-88px)] overflow-y-auto space-y-4 pb-4">
              <SearchCards
                cards={cards}
                query={query}
                onSearchResults={handleSearchResults}
                onClearSearch={handleClearSearch}
                hasActiveSearch={!!searchResult}
              />
              {sidebar}
            </div>
          </aside>

          {/* Card grid */}
          <div className="flex-1 min-w-0">
            {sortedCards.length > 0 ? (
              <>
                <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
                  {visibleCards.map((card: CreditCard, index: number) => (
                    <CreditCardItem
                      key={card.name}
                      card={card}
                      rank={searchResult?.isAiPowered && effectiveSort === 'relevance' ? index + 1 : undefined}
                      aiReason={searchResult?.aiReasonByName[card.name]}
                      netValue={netValueByName.get(card.name)}
                      bestFor={bestFor.get(card.name)}
                    />
                  ))}
                </div>
                {sortedCards.length > visibleCards.length && (
                  <div className="mt-8 flex flex-col items-center gap-2">
                    <Button
                      variant="outline"
                      onClick={() => setPage(p => ({ ...p, count: p.count + PAGE_SIZE }))}
                    >
                      Show more
                    </Button>
                    <p className="text-xs text-muted-foreground">
                      Showing {visibleCards.length} of {sortedCards.length}
                    </p>
                  </div>
                )}
              </>
            ) : (
              <div className="text-center py-16">
                <p className="text-xl font-semibold text-muted-foreground mb-2">No cards match your criteria</p>
                <p className="text-sm text-muted-foreground">Try adjusting your filters or search query</p>
              </div>
            )}

            {pendingCount > 0 && (
              <p className="mt-8 text-xs text-muted-foreground/80 text-center">
                {pendingCount} more cards have been discovered from bank sites and are awaiting
                verified data — they're hidden until their rates and fees are confirmed.
              </p>
            )}
          </div>
        </div>
    </>
  );
};

// The card JSON is most of the app's weight, so it loads in its own chunk.
const LazyCardBrowser = lazy(() =>
  import('@/data/creditCards').then(({ CREDIT_CARDS, PENDING_CARD_COUNT }) => ({
    default: () => <CardBrowser cards={CREDIT_CARDS} pendingCount={PENDING_CARD_COUNT} />,
  })),
);

const BrowserSkeleton = () => (
  <div aria-busy="true" aria-label="Loading cards">
    <Skeleton className="mb-6 h-32 md:h-36 rounded-2xl" />
    <Skeleton className="mb-3 h-7 w-48" />
    <Skeleton className="mb-6 h-7 w-full max-w-xl" />
    <div className="flex gap-8">
      <Skeleton className="hidden lg:block w-72 shrink-0 h-[480px] rounded-xl" />
      <div className="flex-1 grid gap-6 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-64 rounded-xl" />
        ))}
      </div>
    </div>
  </div>
);

const Index = () => {
  return (
    <div className="min-h-screen bg-background">
      <Navigation />

      <main className="container mx-auto px-4 py-6">
        <Suspense fallback={<BrowserSkeleton />}>
          <LazyCardBrowser />
        </Suspense>
      </main>

      <footer className="px-4 py-6 text-center text-xs text-muted-foreground/80">
        Card data partly from{' '}
        <a className="underline" href="https://cardadvisor.in/data" target="_blank" rel="noopener noreferrer">
          CardAdvisor
        </a>{' '}
        and{' '}
        <a
          className="underline"
          href="https://github.com/technomadindie/india-credit-card-benefits"
          target="_blank"
          rel="noopener noreferrer"
        >
          india-credit-card-benefits
        </a>
        , licensed{' '}
        <a
          className="underline"
          href="https://creativecommons.org/licenses/by/4.0/"
          target="_blank"
          rel="noopener noreferrer"
        >
          CC BY 4.0
        </a>
        . Bank-published terms take precedence; always confirm on the bank's site.
      </footer>
    </div>
  );
};

export default Index;
