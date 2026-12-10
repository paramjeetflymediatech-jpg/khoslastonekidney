"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const SERVICE_COLUMNS = [
  {
    title: "Kidney Stone & Endourology",
    links: [
      { label: "Endourology", href: "/endourology/" },
      { label: "RIRS", href: "/rirs/" },
      { label: "Mini PCNL", href: "/mini-pcnl/" },
      { label: "PCNL", href: "/pcnl/" },
      { label: "Semirigid Ureteroscopy", href: "/semirigid-ureteroscopy/" },
    ],
  },
  {
    title: "Prostate & Advanced Urology",
    links: [
      { label: "Trans Urethral Surgery", href: "/trans-urethral-surgery/" },
      {
        label: "HOLEP for Prostate Enlargement",
        href: "/holep-for-prostate-enlargement/",
      },
      { label: "Laparoscopic Urology", href: "/laparoscopic-urology/" },
      {
        label: "Erectile Dysfunction Treatment",
        href: "/erectile-dysfunction-treatment/",
      },
    ],
  },
  {
    title: "Laparoscopic & General Surgery",
    links: [
      { label: "Gallbladder Stone Treatment", href: "/gallbladder-stone-treatment/" },
      {
        label: "Laparoscopic and General Surgery",
        href: "/laparoscopic-and-general-surgery/",
      },
      { label: "Laparoscopic Cholecystectomy", href: "/laparoscopic-cholecystectomy/" },
      { label: "Laparoscopic Appendicectomy", href: "/laparoscopic-appendicectomy/" },
      { label: "Laparoscopic Hysterectomy", href: "/laparoscopic-hysterectomy/" },
      { label: "Laparoscopic Hernia Repair", href: "/laparoscopic-hernia-repair/" },
    ],
  },
];

const ALL_SERVICE_HREFS = new Set(
  SERVICE_COLUMNS.flatMap((col) => col.links.map((l) => l.href))
);

function normalizePath(p: string) {
  if (!p || p === "/") return "/";
  return p.endsWith("/") ? p : `${p}/`;
}

export function SiteHeader() {
  const pathname = usePathname() || "/";
  const currentPath = normalizePath(pathname);

  const [isSticky, setIsSticky] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileServicesOpen, setMobileServicesOpen] = useState(false);

  const closeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dropdownParentRef = useRef<HTMLLIElement>(null);
  const dropdownToggleRef = useRef<HTMLButtonElement>(null);
  const megaMenuRef = useRef<HTMLDivElement>(null);
  const mobileToggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setDropdownOpen(false);
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    let ticking = false;
    const updateHeader = () => {
      setIsSticky(window.scrollY > 42);
      ticking = false;
    };
    const onScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(updateHeader);
        ticking = true;
      }
    };
    updateHeader();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (mobileOpen) {
          setMobileOpen(false);
          mobileToggleRef.current?.focus();
        }
        if (dropdownOpen) {
          setDropdownOpen(false);
          dropdownToggleRef.current?.focus();
        }
      }
    };
    const onResize = () => {
      if (window.innerWidth > 991 && mobileOpen) {
        setMobileOpen(false);
      }
    };
    const onDocClick = (e: MouseEvent) => {
      if (
        dropdownParentRef.current &&
        !dropdownParentRef.current.contains(e.target as Node)
      ) {
        setDropdownOpen(false);
      }
    };

    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onResize);
    document.addEventListener("click", onDocClick);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("click", onDocClick);
    };
  }, [mobileOpen, dropdownOpen]);

  const openDropdown = () => {
    if (closeTimeoutRef.current) clearTimeout(closeTimeoutRef.current);
    setDropdownOpen(true);
  };

  const scheduleCloseDropdown = () => {
    if (closeTimeoutRef.current) clearTimeout(closeTimeoutRef.current);
    closeTimeoutRef.current = setTimeout(() => setDropdownOpen(false), 250);
  };

  const isServicesActive = ALL_SERVICE_HREFS.has(currentPath);

  return (
    <header className="site-header" id="siteHeader">
      {/* 1. TOP BAR */}
      <div className="top-bar" id="topBar">
        <div className="container top-bar-container">
          <div className="top-bar-left">
            <span className="tagline-item">
              <svg
                aria-hidden="true"
                className="top-bar-icon"
                fill="none"
                height="13"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2.2"
                viewBox="0 0 24 24"
                width="13"
              >
                <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
              </svg>
              <span>Better Care</span>
            </span>
            <span aria-hidden="true" className="top-bar-divider">
              •
            </span>
            <span className="tagline-item">
              <svg
                aria-hidden="true"
                className="top-bar-icon"
                fill="none"
                height="13"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2.2"
                viewBox="0 0 24 24"
                width="13"
              >
                <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
              </svg>
              <span>Advanced Treatment</span>
            </span>
            <span aria-hidden="true" className="top-bar-divider">
              •
            </span>
            <span className="tagline-item">
              <svg
                aria-hidden="true"
                className="top-bar-icon"
                fill="none"
                height="13"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2.2"
                viewBox="0 0 24 24"
                width="13"
              >
                <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
              </svg>
              <span>Healthier Tomorrow</span>
            </span>
          </div>

          <div className="top-bar-right">
            <div className="top-bar-contact top-bar-helpline">
              <svg
                aria-hidden="true"
                className="top-bar-icon helpline-icon"
                fill="none"
                height="14"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2.2"
                viewBox="0 0 24 24"
                width="14"
              >
                <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
              </svg>
              <span className="top-bar-label">Surgical Helpline:</span>
              <a className="top-bar-link helpline-num" href="tel:+919878027290">
                +91-98780-27290
              </a>
            </div>

            <div className="top-bar-contact top-bar-phone">
              <svg
                aria-hidden="true"
                className="top-bar-icon"
                fill="none"
                height="13"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2.2"
                viewBox="0 0 24 24"
                width="13"
              >
                <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
              </svg>
              <a className="top-bar-link" href="tel:+919815825257">
                +91-98158-25257
              </a>
            </div>

            <div className="top-bar-contact top-bar-location">
              <svg
                aria-hidden="true"
                className="top-bar-icon"
                fill="none"
                height="13"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2.2"
                viewBox="0 0 24 24"
                width="13"
              >
                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                <circle cx="12" cy="10" r="3" />
              </svg>
              <span>Model Town, Ludhiana-141002</span>
            </div>
          </div>
        </div>
      </div>

      {/* 2. MAIN NAVIGATION BAR */}
      <div className={`main-header${isSticky ? " is-sticky" : ""}`} id="mainHeader">
        <div className="container main-header-container">
          <div className="brand-group">
            <Link
              aria-label="Khosla Stone Kidney & Surgical Centre"
              className="brand-link"
              href="/"
            >
              <img
                alt="Khosla Stone Kidney & Surgical Centre"
                className="brand-logo"
                height={86}
                src="/assets/images/logo/logo-khosla.webp"
                width={280}
              />
            </Link>
          </div>

          <nav aria-label="Main Navigation" className="main-navigation" id="mainNavigation">
            <ul className="nav-menu">
              <li className="nav-item">
                <Link
                  aria-current={currentPath === "/about-us/" ? "page" : undefined}
                  className="nav-link"
                  href="/about-us/"
                >
                  About Us
                </Link>
              </li>

              <li
                ref={dropdownParentRef}
                className={`nav-item dropdown-item${dropdownOpen ? " is-open" : ""}`}
                id="servicesDropdownParent"
                onMouseEnter={openDropdown}
                onMouseLeave={scheduleCloseDropdown}
              >
                <button
                  ref={dropdownToggleRef}
                  aria-controls="servicesMegaMenu"
                  aria-expanded={dropdownOpen}
                  className={`nav-link dropdown-toggle${isServicesActive ? " is-active" : ""}`}
                  id="servicesDropdownToggle"
                  type="button"
                  onClick={() => setDropdownOpen((v) => !v)}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowDown") {
                      e.preventDefault();
                      openDropdown();
                      const firstLink = megaMenuRef.current?.querySelector("a");
                      firstLink?.focus();
                    }
                  }}
                >
                  <span>Services</span>
                  <svg
                    aria-hidden="true"
                    className="dropdown-chevron"
                    fill="none"
                    height="8"
                    viewBox="0 0 12 8"
                    width="12"
                  >
                    <path
                      d="M1.5 1.75L6 6.25L10.5 1.75"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="1.8"
                    />
                  </svg>
                </button>

                <div
                  ref={megaMenuRef}
                  aria-labelledby="servicesDropdownToggle"
                  className="mega-menu"
                  id="servicesMegaMenu"
                  role="region"
                  onMouseEnter={openDropdown}
                  onMouseLeave={scheduleCloseDropdown}
                >
                  <div className="mega-menu-inner">
                    <div className="mega-menu-grid">
                      {SERVICE_COLUMNS.map((col) => (
                        <div className="mega-menu-column" key={col.title}>
                          <div className="mega-menu-header">
                            <span aria-hidden="true" className="mega-col-icon" />
                            <p className="mega-col-title">{col.title}</p>
                          </div>
                          <ul className="mega-col-list">
                            {col.links.map((item) => (
                              <li key={item.href}>
                                <Link
                                  aria-current={
                                    currentPath === item.href ? "page" : undefined
                                  }
                                  className="mega-link"
                                  href={item.href}
                                  onClick={() => setDropdownOpen(false)}
                                >
                                  <span aria-hidden="true" className="mega-bullet" />
                                  <span className="mega-text">{item.label}</span>
                                </Link>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>

                    <div className="mega-menu-footer">
                      <div className="mega-footer-left">
                        <span aria-hidden="true" className="pulse-dot" />
                        <span className="mega-footer-text">
                          24/7 Surgical Support &amp; Emergency Admissions
                        </span>
                      </div>
                      <div className="mega-footer-right">
                        <span className="mega-helpline-label">Surgical Helpline:</span>
                        <a className="mega-helpline-link" href="tel:+919878027290">
                          +91-98780-27290
                        </a>
                      </div>
                    </div>
                  </div>
                </div>
              </li>

              <li className="nav-item">
                <Link
                  aria-current={currentPath === "/our-team/" ? "page" : undefined}
                  className="nav-link"
                  href="/our-team/"
                >
                  Our Team
                </Link>
              </li>
              <li className="nav-item">
                <Link
                  aria-current={currentPath === "/blog/" ? "page" : undefined}
                  className="nav-link"
                  href="/blog/"
                >
                  Blog
                </Link>
              </li>
              <li className="nav-item">
                <Link
                  aria-current={currentPath === "/empanelments/" ? "page" : undefined}
                  className="nav-link"
                  href="/empanelments/"
                >
                  Empanelments
                </Link>
              </li>
              <li className="nav-item">
                <Link
                  aria-current={currentPath === "/virtual-tour/" ? "page" : undefined}
                  className="nav-link"
                  href="/virtual-tour/"
                >
                  Virtual Tour
                </Link>
              </li>
              <li className="nav-item">
                <Link
                  aria-current={currentPath === "/video/" ? "page" : undefined}
                  className="nav-link"
                  href="/video/"
                >
                  Video
                </Link>
              </li>
              <li className="nav-item">
                <Link
                  aria-current={currentPath === "/contact-us/" ? "page" : undefined}
                  className="nav-link"
                  href="/contact-us/"
                >
                  Contact Us
                </Link>
              </li>
            </ul>
          </nav>

          <div className="header-action-wrap">
            <Link
              className="btn-appointment"
              href="/book-appointment/"
              id="headerAppointmentBtn"
            >
              <svg
                aria-hidden="true"
                className="btn-icon"
                fill="none"
                height="16"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                viewBox="0 0 24 24"
                width="16"
              >
                <rect height="18" rx="2" ry="2" width="18" x="3" y="4" />
                <line x1="16" x2="16" y1="2" y2="6" />
                <line x1="8" x2="8" y1="2" y2="6" />
                <line x1="3" x2="21" y1="10" y2="10" />
              </svg>
              <span>Book Appointment</span>
            </Link>

            <button
              ref={mobileToggleRef}
              aria-controls="mobileDrawer"
              aria-expanded={mobileOpen}
              aria-label="Toggle navigation menu"
              className={`mobile-nav-toggle${mobileOpen ? " is-active" : ""}`}
              id="mobileNavToggle"
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
            >
              <span className="hamburger-box">
                <span className="hamburger-bar" />
                <span className="hamburger-bar" />
                <span className="hamburger-bar" />
              </span>
            </button>
          </div>

          <div
            aria-hidden="true"
            className={`mobile-drawer-backdrop${mobileOpen ? " is-visible" : ""}`}
            id="mobileDrawerBackdrop"
            onClick={() => setMobileOpen(false)}
          />

          <div
            aria-label="Mobile Navigation Menu"
            aria-modal="true"
            className={`mobile-nav-drawer${mobileOpen ? " is-open" : ""}`}
            id="mobileDrawer"
            role="dialog"
          >
            <div className="mobile-drawer-inner">
              <div className="drawer-header">
                <div className="drawer-brand">
                  <img
                    alt="Khosla Stone Kidney & Surgical Centre"
                    className="drawer-logo"
                    height={86}
                    loading="lazy"
                    src="/assets/images/logo/logo-khosla.webp"
                    width={280}
                  />
                </div>
                <button
                  aria-label="Close menu"
                  className="drawer-close-btn"
                  id="mobileDrawerClose"
                  type="button"
                  onClick={() => setMobileOpen(false)}
                >
                  <svg
                    fill="none"
                    height="20"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    viewBox="0 0 24 24"
                    width="20"
                  >
                    <line x1="18" x2="6" y1="6" y2="18" />
                    <line x1="6" x2="18" y1="6" y2="18" />
                  </svg>
                </button>
              </div>

              <div className="drawer-body">
                <ul className="mobile-menu-list">
                  <li className="mobile-menu-item">
                    <Link
                      aria-current={currentPath === "/about-us/" ? "page" : undefined}
                      className="mobile-nav-link"
                      href="/about-us/"
                    >
                      About Us
                    </Link>
                  </li>

                  <li className="mobile-menu-item mobile-dropdown-item">
                    <button
                      aria-controls="mobileServicesCollapse"
                      aria-expanded={mobileServicesOpen}
                      className="mobile-accordion-toggle"
                      id="mobileServicesToggle"
                      type="button"
                      onClick={() => setMobileServicesOpen((v) => !v)}
                    >
                      <span>Services</span>
                      <svg
                        aria-hidden="true"
                        className="accordion-arrow"
                        fill="none"
                        height="10"
                        viewBox="0 0 12 8"
                        width="14"
                      >
                        <path
                          d="M1.5 1.75L6 6.25L10.5 1.75"
                          stroke="currentColor"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth="2"
                        />
                      </svg>
                    </button>

                    <div
                      className={`mobile-accordion-content${mobileServicesOpen ? " is-open" : ""}`}
                      id="mobileServicesCollapse"
                    >
                      <ul className="mobile-sub-list">
                        {SERVICE_COLUMNS.map((col) => (
                          <li key={col.title} style={{ listStyle: "none" }}>
                            <div className="mobile-group-header">{col.title}</div>
                            <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
                              {col.links.map((item) => (
                                <li key={item.href}>
                                  <Link
                                    aria-current={
                                      currentPath === item.href ? "page" : undefined
                                    }
                                    className="mobile-sub-link"
                                    href={item.href}
                                  >
                                    {item.label}
                                  </Link>
                                </li>
                              ))}
                            </ul>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </li>

                  <li className="mobile-menu-item">
                    <Link
                      aria-current={currentPath === "/our-team/" ? "page" : undefined}
                      className="mobile-nav-link"
                      href="/our-team/"
                    >
                      Our Team
                    </Link>
                  </li>
                  <li className="mobile-menu-item">
                    <Link
                      aria-current={currentPath === "/blog/" ? "page" : undefined}
                      className="mobile-nav-link"
                      href="/blog/"
                    >
                      Blog
                    </Link>
                  </li>
                  <li className="mobile-menu-item">
                    <Link
                      aria-current={currentPath === "/empanelments/" ? "page" : undefined}
                      className="mobile-nav-link"
                      href="/empanelments/"
                    >
                      Empanelments
                    </Link>
                  </li>
                  <li className="mobile-menu-item">
                    <Link
                      aria-current={currentPath === "/virtual-tour/" ? "page" : undefined}
                      className="mobile-nav-link"
                      href="/virtual-tour/"
                    >
                      Virtual Tour
                    </Link>
                  </li>
                  <li className="mobile-menu-item">
                    <Link
                      aria-current={currentPath === "/video/" ? "page" : undefined}
                      className="mobile-nav-link"
                      href="/video/"
                    >
                      Video
                    </Link>
                  </li>
                  <li className="mobile-menu-item">
                    <Link
                      aria-current={currentPath === "/contact-us/" ? "page" : undefined}
                      className="mobile-nav-link"
                      href="/contact-us/"
                    >
                      Contact Us
                    </Link>
                  </li>
                </ul>

                <div className="drawer-cta-wrap">
                  <Link
                    className="btn-appointment btn-appointment-block"
                    href="/book-appointment/"
                  >
                    <svg
                      aria-hidden="true"
                      className="btn-icon"
                      fill="none"
                      height="16"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      viewBox="0 0 24 24"
                      width="16"
                    >
                      <rect height="18" rx="2" ry="2" width="18" x="3" y="4" />
                      <line x1="16" x2="16" y1="2" y2="6" />
                      <line x1="8" x2="8" y1="2" y2="6" />
                      <line x1="3" x2="21" y1="10" y2="10" />
                    </svg>
                    <span>Book Appointment</span>
                  </Link>
                </div>

                <div className="drawer-contact-card">
                  <p className="drawer-contact-title">Hospital Helpline &amp; Emergency</p>
                  <div className="drawer-contact-row">
                    <span className="drawer-contact-label">Surgical Helpline:</span>
                    <a className="drawer-contact-val val-red" href="tel:+919878027290">
                      +91-98780-27290
                    </a>
                  </div>
                  <div className="drawer-contact-row">
                    <span className="drawer-contact-label">Appointments:</span>
                    <a className="drawer-contact-val" href="tel:+919815825257">
                      +91-98158-25257
                    </a>
                  </div>
                  <div className="drawer-contact-row">
                    <span className="drawer-contact-label">Email:</span>
                    <a
                      className="drawer-contact-val"
                      href="mailto:khosladeepika@rocketmail.com"
                    >
                      khosladeepika@rocketmail.com
                    </a>
                  </div>
                  <div className="drawer-contact-row">
                    <span className="drawer-contact-label">Address:</span>
                    <span className="drawer-contact-val val-address">
                      451, Khosla Hospital, Near Char Khamba Chowk, Model Town,
                      Ludhiana-141002
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
