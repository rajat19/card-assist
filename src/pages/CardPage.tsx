import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import Navigation from '@/components/Navigation';
import CardImagePlaceholder from '@/components/CardImagePlaceholder';
import { CardDetailsBody } from '@/components/CardDetailsSheet';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CREDIT_CARDS } from '@/data/creditCards';
import { getBankColor } from '@/data/bankIcons';
import { cardPageTitle, cardSlug } from '@/lib/slug';
import NotFound from './NotFound';

/** Same as index.html's <title>. */
const SITE_TITLE = 'CardAssist - Smart Credit Card Assistant';

const CARDS_BY_SLUG = new Map(CREDIT_CARDS.map((card) => [cardSlug(card), card]));

/** `/cards/:slug` — the details sheet as a shareable page. scripts/prerender.ts writes its static twin. */
const CardPage = () => {
    const { slug = '' } = useParams();
    const card = CARDS_BY_SLUG.get(slug);

    useEffect(() => {
        if (!card) return;
        window.scrollTo(0, 0); // arriving from a scrolled list
        document.title = cardPageTitle(card);
        // Not the "previous" title: on a direct visit that is the prerendered card title.
        return () => {
            document.title = SITE_TITLE;
        };
    }, [card]);

    if (!card) return <NotFound />;

    const accent = getBankColor(card.bankName).accent;

    return (
        <div className="min-h-screen bg-background">
            <Navigation />
            <main className="container mx-auto max-w-3xl px-4 py-6 pb-28">
                <Link to="/" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
                    <ArrowLeft className="h-4 w-4" /> All cards
                </Link>

                <CardImagePlaceholder card={card} />

                <header className="flex items-start justify-between gap-3 mb-6">
                    <div className="min-w-0">
                        <h1 className="text-2xl font-bold leading-tight" style={{ color: accent }}>{card.name}</h1>
                        <p className="text-sm text-muted-foreground">{card.bankName}</p>
                    </div>
                    <Badge variant="secondary" className="capitalize shrink-0 mt-1">{card.cardType}</Badge>
                </header>

                <CardDetailsBody card={card} />

                <Button asChild className="w-full h-12 text-base font-medium mt-8" style={{ backgroundColor: accent, color: 'white' }}>
                    <a href={card.link} target="_blank" rel="noopener noreferrer">
                        Apply on Bank Website <ExternalLink className="ml-2 h-4 w-4" />
                    </a>
                </Button>
            </main>
        </div>
    );
};

export default CardPage;
