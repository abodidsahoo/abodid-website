import React, {
  Component,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { FloatingMoodboardScene } from "./FloatingMoodboardScene";
import { SHOW_CENTER_NAME } from "./CenterNamePlane";
import { generateSpatialLayout } from "./spatialLayout";
import type { FloatingMoodboardItem } from "./types";
import "./floating-moodboard.css";

interface ErrorBoundaryState {
  hasError: boolean;
}

class CanvasErrorBoundary extends Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    console.error("FloatingMoodboard WebGL error:", error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="fm-fallback" role="alert">
          <p>WebGL hardware acceleration is required for this canvas.</p>
          <a href="/moodboard" className="fm-pill-link">
            Open Archive ↗
          </a>
        </div>
      );
    }
    return this.props.children;
  }
}

interface FloatingMoodboardAppProps {
  items: FloatingMoodboardItem[];
}

export const FloatingMoodboardApp: React.FC<FloatingMoodboardAppProps> = ({
  items,
}) => {
  const [seed, setSeed] = useState<number>(() =>
    Math.floor(Math.random() * 2147483647),
  );
  const [selectedCardIndex, setSelectedCardIndex] = useState<number | null>(
    null,
  );
  const [reducedMotion, setReducedMotion] = useState(false);
  const [webglSupported, setWebglSupported] = useState(true);
  const [showCenterName, setShowCenterName] = useState(SHOW_CENTER_NAME);
  const [hasInteracted, setHasInteracted] = useState(false);

  useEffect(() => {
    const dismissHint = () => setHasInteracted(true);
    window.addEventListener("wheel", dismissHint, { once: true, passive: true });
    window.addEventListener("pointerdown", dismissHint, { once: true, passive: true });
    return () => {
      window.removeEventListener("wheel", dismissHint);
      window.removeEventListener("pointerdown", dismissHint);
    };
  }, []);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get("name") === "0" || params.get("name") === "false") {
        setShowCenterName(false);
      } else if (params.get("name") === "1" || params.get("name") === "true") {
        setShowCenterName(true);
      }
    } catch {
      // ignore URL parsing errors
    }
  }, []);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    try {
      const testCanvas = document.createElement("canvas");
      const gl =
        testCanvas.getContext("webgl2") || testCanvas.getContext("webgl");
      if (!gl) setWebglSupported(false);
    } catch {
      setWebglSupported(false);
    }
  }, []);

  const cards = useMemo(
    () => generateSpatialLayout(items, seed),
    [items, seed],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && selectedCardIndex !== null) {
        e.preventDefault();
        setSelectedCardIndex(null);
      }
      if ((e.key === "r" || e.key === "R") && selectedCardIndex === null) {
        const target = e.target as HTMLElement | null;
        if (
          target &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.isContentEditable)
        ) {
          return;
        }
        setSeed((prev) => (prev * 1103515245 + 12345) & 0x7fffffff);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedCardIndex]);

  const handleShuffle = useCallback(() => {
    setSelectedCardIndex(null);
    setSeed(Math.floor(Math.random() * 2147483647));
  }, []);

  if (!webglSupported || items.length === 0) {
    return (
      <div className="fm-root">
        <div className="fm-fallback">
          <p>
            {items.length === 0
              ? "No images available."
              : "Enable WebGL to view this canvas."}
          </p>
          <a href="/moodboard" className="fm-pill-link">
            Open Archive ↗
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="fm-root">
      <div className="fm-canvas-layer">
        <CanvasErrorBoundary>
          <FloatingMoodboardScene
            items={items}
            cards={cards}
            shuffleKey={seed}
            selectedCardIndex={selectedCardIndex}
            onSelectCard={setSelectedCardIndex}
            reducedMotion={reducedMotion}
            showCenterName={showCenterName}
          />
        </CanvasErrorBoundary>
      </div>

      {/* Bare quiet corner navigation only */}
      <nav className="fm-hud-top" aria-label="Navigation">
        <a
          href="/lab"
          className="fm-icon-btn"
          aria-label="Back to Lab"
          title="Back to Lab"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="m15 18-6-6 6-6" />
          </svg>
        </a>

        <button
          type="button"
          className="fm-icon-btn"
          onClick={handleShuffle}
          aria-label="Shuffle"
          title="Shuffle (R)"
        >
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="m18 14 4 4-4 4" />
            <path d="m18 2 4 4-4 4" />
            <path d="M2 18h1.973a4 4 0 0 0 3.3-1.7l5.454-8.6a4 4 0 0 1 3.3-1.7H22" />
            <path d="M2 6h1.972a4 4 0 0 1 3.6 2.2" />
            <path d="M22 18h-6.041a4 4 0 0 1-3.3-1.8l-.359-.45" />
          </svg>
        </button>
      </nav>

      {/* Quiet three-word instruction fading out cleanly on first interaction */}
      <p
        className={`fm-hint-line ${hasInteracted ? "is-hidden" : ""}`}
        aria-hidden={hasInteracted}
      >
        Click. Drag. Scroll.
      </p>
    </div>
  );
};

export default FloatingMoodboardApp;
