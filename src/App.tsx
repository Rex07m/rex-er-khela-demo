import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { AnimatePresence, MotionConfig } from "framer-motion";
import { PortfolioProvider } from "@/lib/PortfolioContext";
import { SiteLayout } from "@/components/SiteLayout";
import { HomePage } from "@/pages/HomePage";
import { MediaKitPage } from "@/pages/MediaKitPage";
import { PortfolioPage } from "@/pages/PortfolioPage";
import { PartnershipsPage } from "@/pages/PartnershipsPage";
import { ArcadePage } from "@/pages/ArcadePage";
import { AccountPage } from "@/pages/AccountPage";

function AnimatedRoutes() {
  const location = useLocation();
  return (
    <AnimatePresence mode="wait">
      <Routes location={location} key={location.pathname}>
        <Route path="/" element={<HomePage />} />
        <Route path="/media-kit" element={<MediaKitPage />} />
        <Route path="/portfolio" element={<PortfolioPage />} />
        <Route path="/work" element={<Navigate to="/portfolio" replace />} />
        <Route path="/partnerships" element={<PartnershipsPage />} />
        <Route path="/arcade" element={<ArcadePage />} />
        <Route path="/account" element={<AccountPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AnimatePresence>
  );
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <PortfolioProvider>
        <BrowserRouter>
          <SiteLayout>
            <AnimatedRoutes />
          </SiteLayout>
        </BrowserRouter>
      </PortfolioProvider>
    </MotionConfig>
  );
}

export default App;
