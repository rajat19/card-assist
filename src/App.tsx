import { lazy, Suspense, useState } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "next-themes";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Index from "./pages/Index";
import NotFound from "./pages/NotFound";

// Lazy: CardPage imports the card JSON, which must stay out of the main chunk.
const CardPage = lazy(() => import("./pages/CardPage"));
import { CompareProvider } from "./contexts/CompareContext";
import { CompareBar } from "./components/CompareBar";
import { CompareDialog } from "./components/CompareDialog";

const queryClient = new QueryClient();

const CompareApp = () => {
  const [compareOpen, setCompareOpen] = useState(false);

  return (
    <>
      <Routes>
        <Route path="/" element={<Index />} />
        <Route path="/cards/:slug" element={<Suspense fallback={null}><CardPage /></Suspense>} />
        <Route path="*" element={<NotFound />} />
      </Routes>
      <CompareBar onCompareClick={() => setCompareOpen(true)} />
      <CompareDialog open={compareOpen} onOpenChange={setCompareOpen} />
    </>
  );
};

const App = () => (
  <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
  <QueryClientProvider client={queryClient}>
    <CompareProvider>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter basename={import.meta.env.BASE_URL || "/card-assist/"}>
          <CompareApp />
        </BrowserRouter>
      </TooltipProvider>
    </CompareProvider>
  </QueryClientProvider>
  </ThemeProvider>
);

export default App;
