import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import Breadcrumbs from "./Breadcrumbs";
import ThemeToggle from "./ThemeToggle.jsx";
import UiIcon from "./ui/UiIcon.jsx";
import { NAVIGATION_LAYOUTS } from "../config/siteVariants.js";
import { externalProfiles } from "../lib/seoData";
import { CV_DOWNLOAD_URL } from "../lib/cv";

const primaryLinks = [
  { href: "/services", label: "Hire Me" },
  { href: "/work", label: "Work" },
  { href: "/research", label: "Research" },
  { href: "/lab", label: "Lab" },
  { href: "/photography", label: "Photography" },
  { href: "/films", label: "Filmmaking" },
  { href: "/blog", label: "Writing" },
  { href: "/reading", label: "Reading" },
  { href: "/about", label: "About" },
];

const mobilePrimaryLinks = [
  { href: "/work", label: "Work" },
  { href: "/about", label: "About" },
  { href: "/research", label: "Research" },
  { href: "/lab", label: "Lab" },
  { href: "/blog", label: "Writing" },
  { href: "/reading", label: "Reading" },
  { href: "/contact", label: "Contact" },
];

const mobileCtaLink = { href: "/services", label: "Hire Me" };

const secondaryGroups = [
  {
    title: "Resources",
    links: [
      { href: "/resources", label: "Curation" },
      { href: "/tools", label: "Tools" },
      { href: "/notepad", label: "Notepad" },
      { href: "/bsa-schedule", label: "BSA Conference" },
      { href: "/moodboard", label: "Visual Moodboard" },
      { href: "/obsidian-vault", label: "Obsidian Vault" },
      { href: "/research/second-brain", label: "Second Brain Club" },
    ],
  },
  {
    title: "Work With Me",
    links: [
      { href: "/services", label: "Services" },
      { href: "/consulting", label: "Consulting" },
      { href: "/workshops", label: "Workshops" },
      { href: "/obsidian-tutoring", label: "Obsidian Tutoring" },
      { href: "/premiere-pro-masterclass", label: "Premiere Pro Masterclass" },
      { href: "/video-editing-mentor", label: "Video Editing Mentor" },
      { href: "/superprof-video-editing-classes", label: "Superprof Classes" },
      { href: "/collaboration", label: "Collaboration" },
    ],
  },
  {
    title: "Credentials",
    links: [
      { href: "/awards", label: "Awards" },
      { href: "/experience", label: "Experience" },
      { href: "/press", label: "Press" },
      {
        href: CV_DOWNLOAD_URL,
        label: "CV/Resume",
        target: "_blank",
      },
    ],
  },
  {
    title: "Contact",
    links: [
      { href: "mailto:hello@abodid.com", label: "hello@abodid.com" },
      { href: "tel:+919439094370", label: "+91 94390 94370 (IN)" },
      { href: "tel:+447522258768", label: "+44 7522 258768 (UK)" },
    ],
  },
];

const ease = [0.22, 1, 0.36, 1];

const socialLinks = [
  {
    href: "https://www.instagram.com/abodid.sahoo",
    label: "Instagram",
    target: "_blank",
    iconClass: "fa-brands fa-instagram",
  },
  {
    href: "https://uk.linkedin.com/in/abodidsahoo",
    label: "LinkedIn",
    target: "_blank",
    iconClass: "fa-brands fa-linkedin",
  },
  {
    href: "https://vimeo.com/abodidsahoo",
    label: "Vimeo",
    target: "_blank",
    iconClass: "fa-brands fa-vimeo",
  },
  {
    href: "https://github.com/abodidsahoo",
    label: "GitHub",
    target: "_blank",
    iconClass: "fa-brands fa-github",
  },
  externalProfiles.superprof
    ? {
        href: externalProfiles.superprof,
        label: "Superprof",
        target: "_blank",
        iconClass: "fa-solid fa-graduation-cap",
      }
    : null,
].filter(Boolean);

const mobileSocialLinks = socialLinks.filter((link) =>
  ["Instagram", "LinkedIn"].includes(link.label),
);

const mobileMenuAnimationItemCount = mobilePrimaryLinks.length + 2;

const mobileMenuItemVariants = {
  hidden: (index = 0) => ({
    opacity: 0,
    y: 16,
    transition: {
      duration: 0.18,
      delay: Math.max(
        0,
        (mobileMenuAnimationItemCount - 1 - index) * 0.025,
      ),
      ease: "easeIn",
    },
  }),
  visible: (index = 0) => ({
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.38,
      delay: 0.08 + index * 0.055,
      ease,
    },
  }),
};

const queueMenuAnalyticsEvent = (event) => {
  if (typeof window === "undefined") return;

  const payload = {
    ...event,
    menuContext: window.matchMedia("(max-width: 768px)").matches
      ? "mobile"
      : "desktop",
  };

  if (typeof window.__abodidAnalytics?.trackMenuEvent === "function") {
    window.__abodidAnalytics.trackMenuEvent(payload);
    return;
  }

  window.__abodidAnalyticsQueue = window.__abodidAnalyticsQueue || [];
  window.__abodidAnalyticsQueue.push(payload);
};

const sharedMobileMenuStyles = `
  .side-menu-desktop-content {
    display: contents;
  }

  .side-menu-mobile-content {
    display: none;
  }

  @media (max-width: 768px) {
    .side-menu-desktop-content {
      display: none;
    }

    .side-menu-mobile-content {
      width: 100%;
      height: 100%;
      min-height: 0;
      padding: clamp(1.55rem, 6vw, 2.15rem) clamp(1.15rem, 5vw, 1.75rem)
        max(1.25rem, env(safe-area-inset-bottom, 0px));
      display: flex;
      flex-direction: column;
      overflow-y: auto;
      background: var(--color-brand-red);
      color: #ffffff;
    }

    .side-menu-mobile-content a,
    .side-menu-mobile-content button {
      -webkit-tap-highlight-color: transparent;
    }

    .side-menu-mobile-links {
      display: flex;
      flex-direction: column;
      border-top: 1px solid rgba(255, 255, 255, 0.2);
    }

    .side-menu-mobile-link {
      min-height: clamp(58px, 8.2vh, 66px);
      display: flex;
      align-items: center;
      border-bottom: 1px solid rgba(255, 255, 255, 0.2);
      color: inherit;
      font-family: var(--font-display);
      font-size: clamp(2.05rem, 9.4vw, 2.75rem);
      font-weight: 650;
      letter-spacing: -0.045em;
      line-height: 1;
      text-decoration: none;
    }

    .side-menu-mobile-link > span {
      width: 100%;
      display: flex !important;
      align-items: baseline;
      justify-content: space-between;
      gap: 1rem;
    }

    .side-menu-mobile-link-number {
      flex: 0 0 auto;
      color: rgba(255, 255, 255, 0.5);
      font-family: var(--font-mono);
      font-size: 0.62rem;
      font-weight: 700;
      letter-spacing: 0.1em;
    }

    .side-menu-mobile-cta {
      min-height: 56px;
      margin-top: clamp(1rem, 3.4vh, 1.5rem);
      padding: 0.8rem 1rem;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      border: 1px solid rgba(255, 255, 255, 0.72);
      border-radius: 8px;
      color: #ffffff;
      font-family: var(--font-ui);
      font-size: 0.78rem;
      font-weight: 750;
      letter-spacing: 0.11em;
      text-decoration: none;
      text-transform: uppercase;
      transition: background 0.2s ease, color 0.2s ease;
    }

    .side-menu-mobile-cta:hover,
    .side-menu-mobile-cta:focus-visible {
      background: #ffffff;
      color: var(--color-brand-red);
      text-decoration: none;
    }

    .side-menu-mobile-connect {
      margin-top: auto;
      padding-top: clamp(1rem, 3.4vh, 1.6rem);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      border-top: 1px solid rgba(255, 255, 255, 0.3);
    }

    .side-menu-mobile-connect-label {
      margin: 0;
      color: rgba(255, 255, 255, 0.72);
      font-family: var(--font-mono);
      font-size: 0.68rem;
      font-weight: 700;
      letter-spacing: 0.12em;
      text-transform: uppercase;
    }

    .side-menu-mobile-socials {
      display: flex;
      align-items: center;
      gap: 0.65rem;
    }

    .side-menu-mobile-social-link {
      width: 48px;
      height: 48px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border: 1px solid rgba(255, 255, 255, 0.34);
      border-radius: 50%;
      background: rgba(0, 0, 0, 0.08);
      color: #ffffff;
      text-decoration: none;
      transition: background 0.2s ease, border-color 0.2s ease,
        transform 0.2s ease;
    }

    .side-menu-mobile-social-link:hover,
    .side-menu-mobile-social-link:focus-visible {
      border-color: #ffffff;
      background: rgba(255, 255, 255, 0.14);
      transform: translateY(-2px);
    }

    .side-menu-mobile-social-link i {
      font-size: 1.35rem;
      line-height: 1;
    }

    .side-menu-mobile-link:focus-visible,
    .side-menu-mobile-cta:focus-visible,
    .side-menu-mobile-social-link:focus-visible {
      outline: none;
      box-shadow: none;
    }

    .side-menu-mobile-link:focus-visible {
      color: rgba(255, 255, 255, 0.72);
    }

    .side-menu-mobile-cta:focus-visible {
      border-color: #ffffff;
      background: rgba(255, 255, 255, 0.12);
      color: #ffffff;
    }

    .side-menu-mobile-social-link:focus-visible {
      border-color: #ffffff;
      background: rgba(255, 255, 255, 0.14);
    }
  }
`;

const SideMenuRail = ({
  hideThemeToggle = false,
  altTextLogo = null,
  layout = NAVIGATION_LAYOUTS.topBar.id,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [headerOffset, setHeaderOffset] = useState(80);
  const progressBarRef = useRef(null);
  const isOpenRef = useRef(false);
  const selectedDuringOpenRef = useRef(false);
  const isTopBarLayout = layout === NAVIGATION_LAYOUTS.topBar.id;
  const menuPanelId = isTopBarLayout ? "top-menu-panel" : "side-menu-panel";
  const mobileMenuCloseDelay =
    typeof window !== "undefined" &&
    window.matchMedia("(max-width: 768px)").matches
      ? 0.2
      : 0;

  const openMenu = () => {
    if (isOpenRef.current) return;
    selectedDuringOpenRef.current = false;
    isOpenRef.current = true;
    queueMenuAnalyticsEvent({ eventName: "menu_open" });
    setIsOpen(true);
  };

  const closeMenu = () => {
    if (!isOpenRef.current) return;
    if (!selectedDuringOpenRef.current) {
      queueMenuAnalyticsEvent({ eventName: "menu_dismiss" });
    }
    isOpenRef.current = false;
    setIsOpen(false);
  };

  const toggleMenu = () => {
    if (isOpenRef.current) closeMenu();
    else openMenu();
  };

  const handleMenuLinkClick = (link, targetType, position) => {
    selectedDuringOpenRef.current = true;
    queueMenuAnalyticsEvent({
      eventName: "menu_link_click",
      targetLabel: link.label,
      targetUrl: link.href,
      targetType,
      position,
    });
    isOpenRef.current = false;
    setIsOpen(false);
  };

  useEffect(() => {
    const syncHeaderOffset = () => {
      const nav = document.querySelector(
        isTopBarLayout ? ".top-menu-shell" : ".fixed-nav",
      );
      const navHeight = nav?.getBoundingClientRect().height;
      setHeaderOffset(
        Math.round(navHeight || (window.innerWidth <= 768 ? 82 : 88)),
      );
    };

    syncHeaderOffset();
    window.addEventListener("resize", syncHeaderOffset);

    return () => {
      window.removeEventListener("resize", syncHeaderOffset);
    };
  }, [isTopBarLayout]);

  useEffect(() => {
    const progressBar = progressBarRef.current;
    if (!progressBar || typeof window === "undefined") return undefined;

    let frameId = 0;
    let resizeObserver;

    const updateProgress = () => {
      frameId = 0;

      const doc = document.documentElement;
      const maxScroll = Math.max(doc.scrollHeight - doc.clientHeight, 0);
      const progress = maxScroll > 0 ? window.scrollY / maxScroll : 0;
      const clampedProgress = Math.min(Math.max(progress, 0), 1);

      progressBar.style.transform = isTopBarLayout
        ? `scaleX(${clampedProgress})`
        : `scaleY(${clampedProgress})`;
    };

    const requestProgressUpdate = () => {
      if (frameId) return;
      frameId = window.requestAnimationFrame(updateProgress);
    };

    requestProgressUpdate();
    window.addEventListener("scroll", requestProgressUpdate, { passive: true });
    window.addEventListener("resize", requestProgressUpdate);
    window.addEventListener("load", requestProgressUpdate);

    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(requestProgressUpdate);
      resizeObserver.observe(document.body);
    }

    return () => {
      if (frameId) {
        window.cancelAnimationFrame(frameId);
      }
      resizeObserver?.disconnect();
      window.removeEventListener("scroll", requestProgressUpdate);
      window.removeEventListener("resize", requestProgressUpdate);
      window.removeEventListener("load", requestProgressUpdate);
    };
  }, [isTopBarLayout]);

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen]);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        closeMenu();
      }
    };

    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const renderHomeLink = (className) => (
    <a href="/" className={className} aria-label="Abodid Home">
      {altTextLogo ? (
        <span className="mobile-home-pill">{altTextLogo}</span>
      ) : (
        <img
          src="/images/signature-white.png"
          alt="Signature"
          className="mobile-logo-img"
        />
      )}
    </a>
  );

  const renderMobileMenuContent = () => (
    <div className="side-menu-mobile-content">
      <nav className="side-menu-mobile-links" aria-label="Mobile navigation">
        {mobilePrimaryLinks.map((link, index) => (
          <SideMenuLink
            key={link.href}
            href={link.href}
            className="side-menu-mobile-link"
            onClick={() => handleMenuLinkClick(link, "primary", index + 1)}
            slide={6}
            variants={mobileMenuItemVariants}
            initial="hidden"
            animate="visible"
            exit="hidden"
            custom={index}
          >
            <span>{link.label}</span>
            <span className="side-menu-mobile-link-number" aria-hidden="true">
              {String(index + 1).padStart(2, "0")}
            </span>
          </SideMenuLink>
        ))}
      </nav>

      <motion.a
        href={mobileCtaLink.href}
        className="side-menu-mobile-cta"
        variants={mobileMenuItemVariants}
        initial="hidden"
        animate="visible"
        exit="hidden"
        custom={mobilePrimaryLinks.length}
        onClick={() =>
          handleMenuLinkClick(
            mobileCtaLink,
            "cta",
            mobilePrimaryLinks.length + 1,
          )
        }
      >
        <span>{mobileCtaLink.label}</span>
        <UiIcon name="arrow-right" />
      </motion.a>

      <motion.div
        className="side-menu-mobile-connect"
        variants={mobileMenuItemVariants}
        initial="hidden"
        animate="visible"
        exit="hidden"
        custom={mobilePrimaryLinks.length + 1}
      >
        <p className="side-menu-mobile-connect-label">Connect</p>
        <div className="side-menu-mobile-socials" aria-label="Social links">
          {mobileSocialLinks.map((link, index) => (
            <a
              key={link.label}
              href={link.href}
              target={link.target}
              rel="noreferrer"
              className="side-menu-mobile-social-link"
              aria-label={`Open ${link.label}`}
              title={link.label}
              onClick={() =>
                handleMenuLinkClick(
                  link,
                  "social",
                  mobilePrimaryLinks.length + 2 + index,
                )
              }
            >
              <i className={link.iconClass} aria-hidden="true" />
            </a>
          ))}
        </div>
      </motion.div>
    </div>
  );

  const renderMenuContent = () => (
    <>
      <div className="side-menu-desktop-content">
        <div className="side-menu-main">
          {primaryLinks.map((link, index) => (
            <SideMenuLink
              key={link.href}
              href={link.href}
              className="side-menu-primary-link"
              onClick={() => handleMenuLinkClick(link, "primary", index + 1)}
              slide={10}
            >
              {link.label}
            </SideMenuLink>
          ))}
        </div>

        <div className="side-menu-secondary">
          <div className="side-menu-secondary-grid">
            <div className="side-menu-column">
              {secondaryGroups.slice(0, 2).map((group) => (
              <div className="side-menu-group" key={group.title}>
                <div className="side-menu-group-title">{group.title}</div>
                {group.links.map((link, index) => (
                  <SideMenuLink
                    key={`${group.title}-${link.href}`}
                    href={link.href}
                    target={link.target}
                    rel={link.target === "_blank" ? "noreferrer" : undefined}
                    className="side-menu-secondary-link"
                    onClick={() =>
                      handleMenuLinkClick(link, "secondary", index + 1)
                    }
                    slide={8}
                  >
                    {link.label}
                  </SideMenuLink>
                ))}
              </div>
              ))}
            </div>

            <div className="side-menu-column side-menu-column-right">
              <div className="side-menu-group" key="credentials">
                <div className="side-menu-group-title">
                  {secondaryGroups[2].title}
                </div>
                {secondaryGroups[2].links.map((link, index) => (
                  <SideMenuLink
                    key={`${secondaryGroups[2].title}-${link.href}`}
                    href={link.href}
                    target={link.target}
                    rel={link.target === "_blank" ? "noreferrer" : undefined}
                    className="side-menu-secondary-link"
                    onClick={() =>
                      handleMenuLinkClick(link, "secondary", index + 1)
                    }
                    slide={8}
                  >
                    {link.label}
                  </SideMenuLink>
                ))}
              </div>

              <div className="side-menu-group" key="contact">
                <div className="side-menu-group-title">
                  {secondaryGroups[3].title}
                </div>
                {secondaryGroups[3].links.map((link, index) => (
                  <SideMenuLink
                    key={`${secondaryGroups[3].title}-${link.href}`}
                    href={link.href}
                    target={link.target}
                    rel={link.target === "_blank" ? "noreferrer" : undefined}
                    className="side-menu-secondary-link"
                    onClick={() =>
                      handleMenuLinkClick(link, "secondary", index + 1)
                    }
                    slide={8}
                  >
                    {link.label}
                  </SideMenuLink>
                ))}
              </div>

              <div className="side-menu-social-links" aria-label="Social links">
                {socialLinks.map((link, index) => (
                  <motion.a
                    key={link.label}
                    href={link.href}
                    target={link.target}
                    rel="noreferrer"
                    className="side-menu-social-link"
                    aria-label={link.label}
                    title={link.label}
                    onClick={() =>
                      handleMenuLinkClick(link, "social", index + 1)
                    }
                    whileHover={{ y: -2 }}
                    transition={{ duration: 0.12, ease: "easeOut" }}
                  >
                    <i className={link.iconClass} aria-hidden="true" />
                  </motion.a>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
      {renderMobileMenuContent()}
    </>
  );

  if (isTopBarLayout) {
    return (
      <>
        <header className={`top-menu-shell ${isOpen ? "is-open" : ""}`}>
          <div className="top-menu-bar">
            <button
              type="button"
              className="top-menu-button"
              aria-controls={menuPanelId}
              aria-expanded={isOpen}
              aria-label={isOpen ? "Close site menu" : "Open site menu"}
              onClick={toggleMenu}
            >
              <span className="top-menu-icon" aria-hidden="true">
                <span className="top-menu-line" />
                <span className="top-menu-line" />
                <span className="top-menu-line" />
              </span>
              <span className="top-menu-button-text">
                {isOpen ? "Close" : "Menu"}
              </span>
            </button>

            <nav className="top-menu-primary" aria-label="Primary navigation">
              {primaryLinks.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  className="top-menu-primary-link"
                >
                  {link.label}
                </a>
              ))}
            </nav>

            <div className="top-menu-right">
              <div className="top-menu-breadcrumbs">
                <Breadcrumbs variant="mobile" />
              </div>

              <div className="top-menu-actions">
                {!hideThemeToggle ? (
                  <ThemeToggle variant="compact" />
                ) : (
                  <div className="top-menu-spacer" aria-hidden="true" />
                )}
              </div>
            </div>
          </div>

          <div className="top-menu-scroll-track" aria-hidden="true">
            <div ref={progressBarRef} className="top-menu-scroll-bar" />
          </div>
        </header>

        <AnimatePresence>
          {isOpen && (
            <>
              <motion.button
                type="button"
                className="top-menu-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25, ease }}
                onClick={closeMenu}
                aria-label="Close site menu"
              />

              <motion.aside
                id={menuPanelId}
                className="top-menu-panel"
                initial={{ y: "-100%" }}
                animate={{ y: 0 }}
                exit={{
                  y: "-100%",
                  transition: {
                    duration: 0.4,
                    ease,
                    delay: mobileMenuCloseDelay,
                  },
                }}
                transition={{ duration: 0.4, ease }}
                aria-label="Site menu"
              >
                {renderMenuContent()}
              </motion.aside>
            </>
          )}
        </AnimatePresence>

        <style suppressHydrationWarning>{`
          :root {
            --app-rail-width: 0px;
            --app-topbar-height: 88px;
            --app-header-offset: var(--app-topbar-height);
          }

          body {
            padding-left: 0;
            padding-top: var(--app-header-offset);
            overflow-x: hidden;
          }

          .top-menu-shell {
            position: fixed;
            inset: 0 0 auto 0;
            z-index: 10008;
            display: flex;
            flex-direction: column;
            pointer-events: none;
            color: var(--color-primary-text);
          }

          /*
           * React's server renderer escapes the child combinator inside an
           * inline style string (">" becomes "&gt;"), so the old selector
           * did not reliably restore interaction after the shell disabled it.
           */
            .top-menu-bar {
            pointer-events: auto;
          }

            .top-menu-bar {
            height: var(--app-topbar-height);
            display: grid;
            grid-template-columns:
              minmax(150px, 1fr)
              auto
              minmax(150px, 1fr);
            align-items: center;
            gap: clamp(0.85rem, 2.4vw, 2.35rem);
            padding: 0 clamp(1rem, 3vw, 2rem);
            background: #050505;
            border-bottom: 1px solid color-mix(in srgb, var(--color-surface) 12%, transparent);
            box-shadow: 0 14px 36px color-mix(in srgb, var(--ui-shadow-color) 20%, transparent);
          }

            .top-menu-button {
            border: 0;
            background: transparent;
            color: inherit;
            display: inline-flex;
            align-items: center;
            gap: 0.72rem;
            min-width: 0;
            padding: 0;
            cursor: pointer;
            font-family: var(--font-ui);
            font-size: 0.72rem;
            font-weight: 700;
            letter-spacing: 0.08em;
            text-transform: uppercase;
            white-space: nowrap;
            -webkit-tap-highlight-color: transparent;
          }

          .top-menu-button:focus,
          .top-menu-backdrop:focus {
            outline: none;
            box-shadow: none;
          }

          .top-menu-button:focus-visible .top-menu-button-text {
            color: color-mix(in srgb, var(--color-surface) 72%, transparent);
            text-decoration: underline;
            text-decoration-thickness: 1px;
            text-underline-offset: 0.28em;
          }

            .top-menu-icon {
            position: relative;
            width: 30px;
            height: 30px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            flex: 0 0 auto;
          }

            .top-menu-line {
            position: absolute;
            left: 50%;
            width: 28px;
            height: 2px;
            border-radius: 999px;
            background: var(--color-surface);
            transform: translate(-50%, -50%);
            transition: transform 0.24s ease, opacity 0.18s ease, top 0.24s ease;
          }

          .top-menu-line:nth-child(1) {
            top: calc(50% - 7px);
          }

          .top-menu-line:nth-child(2) {
            top: 50%;
          }

          .top-menu-line:nth-child(3) {
            top: calc(50% + 7px);
          }

          .top-menu-shell.is-open .top-menu-line:nth-child(1) {
            top: 50%;
            transform: translate(-50%, -50%) rotate(45deg);
          }

          .top-menu-shell.is-open .top-menu-line:nth-child(2) {
            opacity: 0;
          }

          .top-menu-shell.is-open .top-menu-line:nth-child(3) {
            top: 50%;
            transform: translate(-50%, -50%) rotate(-45deg);
          }

            .top-menu-primary {
            display: flex;
            align-items: center;
            justify-content: center;
            gap: clamp(1rem, 2vw, 1.75rem);
            min-width: 0;
            justify-self: center;
            overflow-x: auto;
            scrollbar-width: none;
          }

          .top-menu-primary::-webkit-scrollbar {
            display: none;
          }

          .top-menu-primary-link {
            color: color-mix(in srgb, var(--color-surface) 78%, transparent);
            text-decoration: none;
            cursor: pointer;
            font-family: var(--font-ui);
            font-size: clamp(0.98rem, 0.9vw, 1.08rem);
            font-weight: 420;
            letter-spacing: 0.01em;
            line-height: 1.2;
            white-space: nowrap;
            position: relative;
            padding: 0.24rem 0;
            transition: color 0.32s cubic-bezier(0.45, 0, 0.2, 1);
          }

          .top-menu-primary-link::after {
            content: "";
            position: absolute;
            left: 0;
            right: 0;
            bottom: -0.34rem;
            height: 1px;
            background: var(--color-glitch-red);
            transform: scaleX(0);
            transform-origin: right center;
            transition: transform 0.34s cubic-bezier(0.45, 0, 0.2, 1);
          }

          .top-menu-primary-link:hover,
          .top-menu-primary-link:focus-visible {
            color: #fff4f1;
          }

          .top-menu-primary-link:hover::after,
          .top-menu-primary-link:focus-visible::after {
            transform: scaleX(1);
            transform-origin: left center;
          }

            .top-menu-breadcrumbs {
            min-width: 0;
            max-width: min(28vw, 360px);
            overflow: hidden;
          }

          .top-menu-breadcrumbs .breadcrumbs-nav.mobile {
            width: 100%;
            margin: 0;
          }

          .top-menu-breadcrumbs .breadcrumbs-nav.mobile .breadcrumb-list {
            justify-content: flex-end;
            flex-wrap: nowrap;
            gap: 0.58rem;
            overflow: hidden;
            font-size: 0.72rem;
            letter-spacing: 0.06em;
            color: color-mix(in srgb, var(--color-surface) 68%, transparent);
            text-overflow: ellipsis;
          }

          .top-menu-breadcrumbs .breadcrumbs-nav.mobile .breadcrumb-item {
            min-width: 0;
          }

          .top-menu-breadcrumbs .breadcrumbs-nav.mobile .current-page,
          .top-menu-breadcrumbs .breadcrumbs-nav.mobile .breadcrumb-link {
            display: block;
            overflow: hidden;
            text-overflow: ellipsis;
          }

          .top-menu-actions {
            display: inline-flex;
            align-items: center;
            justify-content: flex-end;
            min-width: 54px;
          }

            .top-menu-right {
            display: flex;
            align-items: center;
            justify-content: flex-end;
            gap: clamp(0.8rem, 1.8vw, 1.35rem);
            min-width: 0;
          }

          .top-menu-spacer {
            width: 54px;
            height: 30px;
          }

          .top-menu-scroll-track {
            position: absolute;
            left: 0;
            right: 0;
            bottom: 0;
            height: 3px;
            background: transparent;
            pointer-events: none;
          }

          .top-menu-scroll-bar {
            width: 100%;
            height: 100%;
            background: var(--color-surface);
            transform: scaleX(0);
            transform-origin: left center;
            will-change: transform;
          }

          .top-menu-backdrop {
            position: fixed;
            inset: var(--app-header-offset) 0 0 0;
            border: 0;
            background: rgba(4, 4, 4, 0.42);
            z-index: 10002;
            cursor: pointer;
          }

            .top-menu-panel {
            position: fixed;
            top: var(--app-header-offset);
            left: 0;
            right: 0;
            z-index: 10003;
            display: grid;
            grid-template-columns: minmax(250px, 0.7fr) minmax(0, 1.3fr);
            max-height: calc(100vh - var(--app-header-offset));
            overflow: auto;
            background: color-mix(in srgb, var(--color-surface) 96%, transparent);
            box-shadow: 0 28px 70px color-mix(in srgb, var(--ui-shadow-color) 34%, transparent);
            cursor: auto !important;
          }

            .top-menu-panel .side-menu-main {
            min-height: min(460px, calc(100vh - var(--app-header-offset)));
            background: var(--color-brand-red);
            color: var(--color-primary-text);
            padding: clamp(2rem, 4vw, 3.6rem);
            display: flex;
            flex-direction: column;
            justify-content: center;
            gap: 1rem;
          }

          .top-menu-panel .side-menu-primary-link {
            color: inherit;
            text-decoration: none;
            font-family: var(--font-display);
            font-size: clamp(1.85rem, 3.1vw, 3.2rem);
            font-weight: 650;
            letter-spacing: -0.03em;
            line-height: 1.02;
            width: fit-content;
            display: block;
            cursor: pointer !important;
          }

            .top-menu-panel .side-menu-secondary {
            background: color-mix(in srgb, var(--color-surface) 96%, transparent);
            color: #171717;
            padding: clamp(2rem, 4vw, 3.6rem);
            overflow: auto;
            display: flex;
            align-items: center;
          }

          .top-menu-panel .side-menu-secondary-grid {
            display: grid;
            grid-template-columns: minmax(0, 1fr) minmax(0, 0.96fr);
            gap: clamp(1.6rem, 3vw, 3rem);
            width: 100%;
            align-items: start;
          }

          .top-menu-panel .side-menu-column {
            display: flex;
            flex-direction: column;
            gap: 1.85rem;
          }

          .top-menu-panel .side-menu-group {
            display: flex;
            flex-direction: column;
            gap: 0.24rem;
            min-width: 0;
          }

          .top-menu-panel .side-menu-group-title {
            font-family: var(--font-mono);
            font-size: 0.86rem;
            font-weight: 800;
            text-transform: uppercase;
            letter-spacing: 0.12em;
            color: #111;
            margin-bottom: 0.48rem;
          }

          .top-menu-panel .side-menu-secondary-link {
            color: #414141;
            text-decoration: none;
            font-family: var(--font-mono);
            font-size: 0.9rem;
            font-weight: 500;
            line-height: 1.48;
            width: fit-content;
            display: block;
            transition: color 0.2s ease, opacity 0.2s ease;
            cursor: pointer !important;
          }

          .top-menu-panel .side-menu-secondary-link:hover {
            color: var(--color-brand-red);
            opacity: 0.7;
          }

          .top-menu-panel .side-menu-social-links {
            display: flex;
            align-items: center;
            gap: 1.1rem;
            flex-wrap: wrap;
            justify-content: flex-start;
            padding-top: 0.55rem;
          }

          .top-menu-panel .side-menu-social-link {
            width: auto;
            height: auto;
            border: 0;
            color: #2d2d2d;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            background: transparent;
            transition: color 0.2s ease, opacity 0.2s ease, transform 0.2s ease;
            cursor: pointer !important;
          }

          .top-menu-panel .side-menu-social-link:hover {
            color: var(--color-brand-red);
            opacity: 0.8;
          }

          .top-menu-panel .side-menu-social-link i {
            font-size: 1.5rem;
            line-height: 1;
          }

          [data-theme="light"] .top-menu-bar {
            background: var(--color-surface);
            color: #0f172a;
            border-color: rgba(15, 23, 42, 0.12);
          }

          [data-theme="light"] .top-menu-bar {
            box-shadow: 0 14px 36px rgba(15, 23, 42, 0.08);
          }

          [data-theme="light"] .top-menu-line,
          [data-theme="light"] .top-menu-scroll-bar {
            background: #0f172a;
          }

          [data-theme="light"] .top-menu-primary-link {
            color: rgba(15, 23, 42, 0.72);
          }

          [data-theme="light"] .top-menu-primary-link:hover,
          [data-theme="light"] .top-menu-primary-link:focus-visible {
            color: var(--color-brand-red);
          }

          [data-theme="light"] .top-menu-breadcrumbs .breadcrumbs-nav.mobile .breadcrumb-list {
            color: rgba(15, 23, 42, 0.62);
          }

          [data-theme="light"] .top-menu-primary-link::after {
            background: var(--color-brand-red);
          }

          [data-theme="light"] .top-menu-button:focus-visible .top-menu-button-text {
            color: rgba(15, 23, 42, 0.68);
          }

          @media (max-width: 980px) {
            .top-menu-bar {
              grid-template-columns: auto minmax(0, 1fr);
            }

            .top-menu-primary {
              display: none;
            }

            .top-menu-right {
              justify-self: end;
            }

            .top-menu-panel {
              grid-template-columns: 1fr;
            }

            .top-menu-panel .side-menu-main {
              min-height: auto;
              padding: 1.8rem clamp(1rem, 5vw, 2rem);
            }

            .top-menu-panel .side-menu-secondary {
              padding: 1.6rem clamp(1rem, 5vw, 2rem) 2rem;
              align-items: flex-start;
            }
          }

          @media (max-width: 768px) {
            :root {
              --app-topbar-height: calc(82px + env(safe-area-inset-top, 0px));
            }

            .top-menu-bar {
              grid-template-columns: auto minmax(0, 1fr) auto;
              padding: env(safe-area-inset-top, 0px) 1rem 0;
              gap: 0.9rem;
            }

            .top-menu-button {
              min-width: 64px;
              font-size: 0.7rem;
            }

            .top-menu-icon {
              width: 24px;
              height: 24px;
            }

            .top-menu-line {
              width: 22px;
            }

            .top-menu-breadcrumbs {
              display: none;
            }

            .top-menu-panel {
              height: calc(100vh - var(--app-header-offset));
              height: calc(100dvh - var(--app-header-offset));
              max-height: calc(100vh - var(--app-header-offset));
              max-height: calc(100dvh - var(--app-header-offset));
              display: block;
              overflow: hidden;
              background: var(--color-brand-red);
            }
          }

          ${sharedMobileMenuStyles}
        `}</style>
      </>
    );
  }

  return (
    <>
      <div className={`mobile-nav-shell ${isOpen ? "is-open" : ""}`}>
        <div className="mobile-topbar">
          <button
            type="button"
            className="mobile-topbar-button mobile-topbar-menu"
            aria-controls={menuPanelId}
            aria-expanded={isOpen}
            aria-label={isOpen ? "Close site menu" : "Open site menu"}
            onClick={toggleMenu}
          >
            <span className="mobile-menu-icon" aria-hidden="true">
              <span className="mobile-hamburger-line" />
              <span className="mobile-hamburger-line" />
              <span className="mobile-hamburger-line" />
            </span>
            <span className="mobile-menu-text">{isOpen ? "Close" : "Menu"}</span>
          </button>

          <div className="mobile-topbar-brand">
            {renderHomeLink("mobile-logo-link")}
          </div>

          {!hideThemeToggle ? (
            <ThemeToggle variant="compact" />
          ) : (
            <div className="mobile-topbar-spacer" aria-hidden="true" />
          )}
        </div>

        <div className="mobile-breadcrumb-bar">
          <Breadcrumbs variant="mobile" />
        </div>
      </div>

      <div
        className={`side-menu-shell ${isOpen ? "is-open" : ""}`}
        style={{
          "--header-offset": `${headerOffset}px`,
          "--side-menu-top": "0px",
          "--side-panel-height": "100vh",
        }}
      >
        <div className="side-menu-rail">
          <div className="rail-top-group">
            <button
              type="button"
              className="rail-action-btn rail-action-top"
              aria-controls={menuPanelId}
              aria-expanded={isOpen}
              aria-label={isOpen ? "Close site menu" : "Open site menu"}
              onClick={toggleMenu}
            >
              <span className="side-menu-rail-top" aria-hidden="true">
                <span className="hamburger-line" />
                <span className="hamburger-line" />
                <span className="hamburger-line" />
              </span>
            </button>

            {!hideThemeToggle && <ThemeToggle />}
          </div>

          <div className="rail-bottom-group">
            <div className="vertical-breadcrumbs-wrapper">
              <Breadcrumbs variant="vertical" />
            </div>

            <button
              type="button"
              className="rail-action-btn rail-action-bottom"
              aria-controls={menuPanelId}
              aria-expanded={isOpen}
              onClick={toggleMenu}
              aria-label={isOpen ? "Close site menu" : "Open site menu"}
            >
              <span className="side-menu-rail-label">Menu</span>
            </button>
          </div>

          <div className="side-menu-scroll-track" aria-hidden="true">
            <div ref={progressBarRef} className="side-menu-scroll-bar" />
          </div>
        </div>

        <AnimatePresence>
          {isOpen && (
            <>
              <motion.button
                type="button"
                className="side-menu-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.3, ease }}
                onClick={closeMenu}
                aria-label="Close side menu"
              />

              <motion.aside
                id={menuPanelId}
                className="side-menu-panel"
                initial={{ x: "-100%" }}
                animate={{ x: 0 }}
                exit={{
                  x: "-100%",
                  transition: {
                    duration: 0.45,
                    ease,
                    delay: mobileMenuCloseDelay,
                  },
                }}
                transition={{ duration: 0.45, ease }}
                aria-label="Site menu"
              >
                <div className="side-menu-desktop-content">
                  <div className="side-menu-main">
                  {primaryLinks.map((link) => (
                    <SideMenuLink
                      key={link.href}
                      href={link.href}
                      className="side-menu-primary-link"
                      onClick={closeMenu}
                      slide={10}
                    >
                      {link.label}
                    </SideMenuLink>
                  ))}
                </div>

                  <div className="side-menu-secondary">
                  <div className="side-menu-secondary-grid">
                    <div className="side-menu-column">
                      {secondaryGroups.slice(0, 2).map((group) => (
                        <div className="side-menu-group" key={group.title}>
                          <div className="side-menu-group-title">{group.title}</div>
                          {group.links.map((link) => (
                            <SideMenuLink
                              key={`${group.title}-${link.href}`}
                              href={link.href}
                              target={link.target}
                              rel={
                                link.target === "_blank" ? "noreferrer" : undefined
                              }
                              className="side-menu-secondary-link"
                              onClick={closeMenu}
                              slide={8}
                            >
                              {link.label}
                            </SideMenuLink>
                          ))}
                        </div>
                      ))}
                    </div>

                    <div className="side-menu-column side-menu-column-right">
                      <div className="side-menu-group" key="credentials">
                        <div className="side-menu-group-title">
                          {secondaryGroups[2].title}
                        </div>
                        {secondaryGroups[2].links.map((link) => (
                          <SideMenuLink
                            key={`${secondaryGroups[2].title}-${link.href}`}
                            href={link.href}
                            target={link.target}
                            rel={
                              link.target === "_blank" ? "noreferrer" : undefined
                            }
                            className="side-menu-secondary-link"
                            onClick={closeMenu}
                            slide={8}
                          >
                            {link.label}
                          </SideMenuLink>
                        ))}
                      </div>

                      <div className="side-menu-group" key="contact">
                        <div className="side-menu-group-title">
                          {secondaryGroups[3].title}
                        </div>
                        {secondaryGroups[3].links.map((link) => (
                          <SideMenuLink
                            key={`${secondaryGroups[3].title}-${link.href}`}
                            href={link.href}
                            target={link.target}
                            rel={
                              link.target === "_blank" ? "noreferrer" : undefined
                            }
                            className="side-menu-secondary-link"
                            onClick={closeMenu}
                            slide={8}
                          >
                            {link.label}
                          </SideMenuLink>
                        ))}
                      </div>

                      <div className="side-menu-social-links" aria-label="Social links">
                        {socialLinks.map((link) => (
                          <motion.a
                            key={link.label}
                            href={link.href}
                            target={link.target}
                            rel="noreferrer"
                            className="side-menu-social-link"
                            aria-label={link.label}
                            title={link.label}
                            onClick={closeMenu}
                            whileHover={{ y: -2 }}
                            transition={{ duration: 0.12, ease: "easeOut" }}
                          >
                            <i className={link.iconClass} aria-hidden="true" />
                          </motion.a>
                        ))}
                      </div>
                    </div>
                  </div>
                  </div>
                </div>
                {renderMobileMenuContent()}
              </motion.aside>
            </>
          )}
        </AnimatePresence>
      </div>

      <style suppressHydrationWarning>{`
        :root {
          --app-rail-width: 76px;
          --mobile-topbar-height: 72px;
          --mobile-breadcrumb-height: 44px;
          --mobile-header-offset: calc(
            var(--mobile-topbar-height) + var(--mobile-breadcrumb-height)
          );
        }

        body {
          padding-left: var(--app-rail-width);
          overflow-x: hidden;
        }

          .fixed-nav {
          left: var(--app-rail-width) !important;
          width: calc(100% - var(--app-rail-width)) !important;
        }

          .mobile-nav-shell {
          display: none;
        }

          .side-menu-shell {
          --rail-width: var(--app-rail-width);
          --panel-width: min(720px, calc(100vw - var(--app-rail-width)));
          --panel-gap: 0px;
          position: fixed;
          top: 0;
          left: 0;
          z-index: 10006;
          pointer-events: none;
        }

        .side-menu-rail,
        .side-menu-backdrop,
          .side-menu-panel {
          pointer-events: auto;
        }

          .side-menu-rail {
          position: relative;
          z-index: 10005;
          width: var(--rail-width);
          height: 100vh;
          border: 0;
          border-radius: 0;
          background: var(--color-brand-red);
          color: var(--color-primary-text);
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: space-between;
          padding: 1.15rem 0.65rem 2.5rem;
          box-shadow: 0 22px 44px color-mix(in srgb, var(--ui-shadow-color) 28%, transparent);
          transition: box-shadow 0.25s ease, border-radius 0.25s ease;
        }

        .side-menu-rail:hover {
          box-shadow: 0 26px 50px color-mix(in srgb, var(--ui-shadow-color) 34%, transparent);
        }

        .side-menu-scroll-track {
          position: absolute;
          top: 0;
          right: 0;
          width: 4px;
          height: 100vh;
          background: transparent;
          pointer-events: none;
          transition: opacity 0.3s ease;
        }

        .side-menu-shell.is-open .side-menu-scroll-track {
          opacity: 0;
        }

        .side-menu-scroll-bar {
          width: 100%;
          height: 100%;
          background: var(--color-surface);
          transform: scaleY(0);
          transform-origin: top center;
          will-change: transform;
        }

        .rail-action-btn {
          background: transparent;
          border: none;
          color: inherit;
          cursor: pointer;
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 0;
        }

        .side-menu-rail-top {
          position: relative;
          width: 34px;
          height: 34px;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .rail-top-group {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 2.4rem;
          width: 100%;
        }

        .rail-bottom-group {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 1.5rem;
          width: 100%;
        }

        .vertical-breadcrumbs-wrapper {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: flex-end;
          width: 100%;
        }

        .hamburger-line {
          position: absolute;
          top: 50%;
          left: 50%;
          width: 34px;
          height: 2px;
          border-radius: 999px;
          background: var(--color-surface);
          display: block;
          margin: 0;
          transform-origin: center;
          transition: transform 0.24s ease, opacity 0.18s ease;
          transform: translate(-50%, -50%);
        }

        .hamburger-line:nth-child(1) {
          transform: translate(-50%, calc(-50% - 8px));
        }

        .hamburger-line:nth-child(2) {
          transform: translate(-50%, -50%);
        }

        .hamburger-line:nth-child(3) {
          transform: translate(-50%, calc(-50% + 8px));
        }

        .side-menu-shell.is-open .hamburger-line:nth-child(1) {
          transform: translate(-50%, -50%) rotate(45deg);
        }

        .side-menu-shell.is-open .hamburger-line:nth-child(2) {
          opacity: 0;
        }

        .side-menu-shell.is-open .hamburger-line:nth-child(3) {
          transform: translate(-50%, -50%) rotate(-45deg);
        }

        .side-menu-rail-label {
          font-family: var(--font-ui);
          font-size: 0.84rem;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.62em;
          writing-mode: vertical-rl;
          transform: rotate(180deg);
          line-height: 1;
          white-space: nowrap;
          transition: letter-spacing 0.25s ease;
        }

        .side-menu-shell.is-open .side-menu-rail-label {
          letter-spacing: 0.32em;
        }

          .side-menu-backdrop {
          position: fixed;
          inset: 0;
          border: 0;
          background: rgba(4, 4, 4, 0.18);
          z-index: 10002;
          cursor: pointer;
        }

          .side-menu-panel {
          position: fixed;
          top: var(--side-menu-top);
          left: var(--rail-width);
          width: var(--panel-width);
          height: var(--side-panel-height);
          display: grid;
          grid-template-rows: minmax(300px, 51%) 1fr;
          background: color-mix(in srgb, var(--color-surface) 92%, transparent);
          z-index: 10003;
          border-radius: 0;
          overflow: hidden;
          border: none;
          box-shadow: 0 28px 70px color-mix(in srgb, var(--ui-shadow-color) 34%, transparent);
          transform-origin: left center;
          cursor: auto !important;
        }

          .side-menu-main {
          background: var(--color-brand-red);
          color: var(--color-primary-text);
          padding: 2.45rem 2.5rem 2.55rem 2.9rem;
          display: flex;
          flex-direction: column;
          justify-content: center;
          gap: 1rem;
        }

          .side-menu-primary-link {
          color: inherit;
          text-decoration: none;
          font-family: var(--font-display);
          font-size: clamp(1.95rem, 2.65vw, 3rem);
          font-weight: 650;
          letter-spacing: -0.03em;
          line-height: 1.02;
          width: fit-content;
          display: block;
          cursor: pointer !important;
        }

          .side-menu-secondary {
          background: color-mix(in srgb, var(--color-surface) 96%, transparent);
          color: #171717;
          padding: 1.7rem 2.3rem 1.85rem 2.85rem;
          overflow: hidden;
          display: block;
        }

          .side-menu-secondary-grid {
          display: grid;
          grid-template-columns: minmax(0, 1fr) minmax(0, 0.96fr);
          gap: 1.75rem;
          width: 100%;
          align-items: start;
        }

        .side-menu-column {
          display: flex;
          flex-direction: column;
          gap: 1.85rem;
        }

        .side-menu-column-right {
          justify-content: flex-start;
        }

        .side-menu-group {
          display: flex;
          flex-direction: column;
          gap: 0.24rem;
          min-width: 0;
        }

        .side-menu-group-title {
          font-family: var(--font-mono);
          font-size: 0.86rem;
          font-weight: 800;
          text-transform: uppercase;
          letter-spacing: 0.12em;
          color: #111;
          margin-bottom: 0.48rem;
        }

        .side-menu-secondary-link {
          color: #414141;
          text-decoration: none;
          font-family: var(--font-mono);
          font-size: 0.88rem;
          font-weight: 500;
          line-height: 1.48;
          width: fit-content;
          display: block;
          transition: color 0.2s ease, opacity 0.2s ease;
          cursor: pointer !important;
        }

        .side-menu-secondary-link:hover {
          color: var(--color-brand-red);
          opacity: 0.7;
        }

        .side-menu-social-links {
          display: flex;
          align-items: center;
          gap: 1.1rem;
          flex-wrap: wrap;
          justify-content: flex-start;
          padding-top: 0.55rem;
        }

        .side-menu-social-link {
          width: auto;
          height: auto;
          border: 0;
          color: #2d2d2d;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          background: transparent;
          transition: color 0.2s ease, opacity 0.2s ease, transform 0.2s ease;
          cursor: pointer !important;
        }

        .side-menu-social-link:hover {
          color: var(--color-brand-red);
          opacity: 0.8;
        }

        .side-menu-social-link i {
          font-size: 1.5rem;
          line-height: 1;
        }

        @media (max-width: 980px) {
          .side-menu-shell {
            --panel-width: min(540px, calc(100vw - 1rem));
            --panel-gap: 0px;
          }

          .side-menu-panel {
            grid-template-rows: auto 1fr;
          }

          .side-menu-main,
          .side-menu-secondary {
            padding-left: 1.6rem;
            padding-right: 1.6rem;
          }

          .side-menu-primary-link {
            font-size: clamp(1.55rem, 5.4vw, 2.2rem);
          }

          .side-menu-secondary {
            overflow: auto;
          }

          .side-menu-secondary-grid {
            grid-template-columns: 1fr;
          }
        }

        @media (max-width: 768px) {
          :root {
            --app-rail-width: 0px;
            --mobile-topbar-height: calc(72px + env(safe-area-inset-top, 0px));
            --mobile-breadcrumb-height: 44px;
            --mobile-header-offset: calc(
              var(--mobile-topbar-height) + var(--mobile-breadcrumb-height)
            );
          }

          body {
            padding-left: 0;
            padding-top: var(--mobile-header-offset);
          }

          .fixed-nav {
            left: 0 !important;
            width: 100% !important;
          }

          .mobile-nav-shell {
            position: fixed;
            inset: 0 0 auto 0;
            z-index: 10008;
            display: flex;
            flex-direction: column;
            pointer-events: none;
          }

          .mobile-topbar,
          .mobile-breadcrumb-bar {
            pointer-events: auto;
          }

          .mobile-topbar {
            height: var(--mobile-topbar-height);
            padding: env(safe-area-inset-top, 0px) 1rem 0;
            display: grid;
            grid-template-columns: auto 1fr auto;
            align-items: center;
            gap: 0.9rem;
            background: #050505;
            color: var(--color-primary-text);
            border-bottom: 1px solid color-mix(in srgb, var(--color-surface) 12%, transparent);
          }

          .mobile-topbar-brand {
            display: flex;
            justify-content: center;
            min-width: 0;
          }

          .mobile-logo-link {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            min-width: 0;
            text-decoration: none;
            cursor: pointer;
          }

          .mobile-logo-img {
            display: block;
            width: auto;
            height: 40px;
            max-width: min(42vw, 180px);
            object-fit: contain;
          }

          .mobile-home-pill {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            min-height: 32px;
            padding: 0.45rem 0.95rem;
            border: 1px solid color-mix(in srgb, var(--color-surface) 26%, transparent);
            border-radius: 999px;
            color: var(--color-primary-text);
            font-family: var(--font-ui);
            font-size: 0.7rem;
            font-weight: 600;
            letter-spacing: 0.08em;
            text-transform: uppercase;
            white-space: nowrap;
          }

          .mobile-topbar-button {
            border: 0;
            background: transparent;
            color: inherit;
            display: inline-flex;
            align-items: center;
            gap: 0.75rem;
            padding: 0;
            min-width: 64px;
            cursor: pointer;
            font-family: var(--font-ui);
            text-transform: uppercase;
            letter-spacing: 0.08em;
            font-size: 0.7rem;
            -webkit-tap-highlight-color: transparent;
          }

          .mobile-topbar-button:focus,
          .side-menu-backdrop:focus,
          .rail-action-btn:focus {
            outline: none;
            box-shadow: none;
          }

          .mobile-topbar-button:focus-visible .mobile-menu-text {
            text-decoration: underline;
            text-decoration-thickness: 1px;
            text-underline-offset: 0.28em;
          }

          .mobile-topbar-menu {
            justify-self: start;
          }

          .mobile-menu-icon {
            position: relative;
            width: 24px;
            height: 24px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            flex: 0 0 auto;
          }

          .mobile-hamburger-line {
            position: absolute;
            left: 50%;
            width: 22px;
            height: 2px;
            border-radius: 999px;
            background: var(--color-surface);
            transform: translate(-50%, -50%);
            transition: transform 0.24s ease, opacity 0.18s ease;
          }

          .mobile-hamburger-line:nth-child(1) {
            top: calc(50% - 6px);
          }

          .mobile-hamburger-line:nth-child(2) {
            top: 50%;
          }

          .mobile-hamburger-line:nth-child(3) {
            top: calc(50% + 6px);
          }

          .mobile-nav-shell.is-open .mobile-hamburger-line:nth-child(1) {
            top: 50%;
            transform: translate(-50%, -50%) rotate(45deg);
          }

          .mobile-nav-shell.is-open .mobile-hamburger-line:nth-child(2) {
            opacity: 0;
          }

          .mobile-nav-shell.is-open .mobile-hamburger-line:nth-child(3) {
            top: 50%;
            transform: translate(-50%, -50%) rotate(-45deg);
          }

          .mobile-menu-text {
            color: color-mix(in srgb, var(--color-surface) 84%, transparent);
          }

          .mobile-topbar-spacer {
            width: 50px;
            height: 28px;
          }

          .mobile-breadcrumb-bar {
            height: var(--mobile-breadcrumb-height);
            display: flex;
            align-items: center;
            padding: 0 1rem;
            background: #050505;
            color: var(--color-primary-text);
            border-bottom: 1px solid color-mix(in srgb, var(--color-surface) 8%, transparent);
          }

          .side-menu-shell {
            --rail-width: 0px;
            --panel-width: 100vw;
            --panel-gap: 0px;
          }

          .side-menu-rail {
            display: none;
          }

          .side-menu-backdrop {
            inset: var(--mobile-header-offset) 0 0 0;
            background: rgba(4, 4, 4, 0.7);
          }

          .side-menu-panel {
            top: var(--mobile-header-offset);
            left: 0;
            width: 100vw;
            height: calc(100vh - var(--mobile-header-offset));
            height: calc(100dvh - var(--mobile-header-offset));
            display: block;
            overflow: hidden;
            background: var(--color-brand-red);
            border-radius: 0;
            box-shadow: 0 22px 50px color-mix(in srgb, var(--ui-shadow-color) 42%, transparent);
          }

          .side-menu-main {
            gap: 1.05rem;
            padding-top: 1.65rem;
            padding-bottom: 1.65rem;
          }

          .side-menu-secondary {
            gap: 1rem;
          }

          .side-menu-primary-link {
            font-size: clamp(1.4rem, 6vw, 2rem);
          }
        }

        ${sharedMobileMenuStyles}
      `}</style>
    </>
  );
};

const SideMenuLink = ({ children, className, slide = 8, ...props }) => {
  return (
    <motion.a className={className} {...props}>
      <motion.span
        style={{ display: "inline-block" }}
        transition={{ duration: 0.05, ease: "easeOut" }}
        whileHover={{ x: slide }}
      >
        {children}
      </motion.span>
    </motion.a>
  );
};

export default SideMenuRail;
