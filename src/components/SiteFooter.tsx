import Link from "next/link";

const FOOTER_SERVICES = [
  { label: "Endourology", href: "/endourology/" },
  { label: "RIRS", href: "/rirs/" },
  { label: "Mini PCNL", href: "/mini-pcnl/" },
  { label: "Semirigid Ureteroscopy", href: "/semirigid-ureteroscopy/" },
  { label: "Trans Urethral Surgery", href: "/trans-urethral-surgery/" },
  { label: "HOLEP", href: "/holep-for-prostate-enlargement/" },
  { label: "Laparoscopic Urology", href: "/laparoscopic-urology/" },
  { label: "Erectile Dysfunction Treatment", href: "/erectile-dysfunction-treatment/" },
  { label: "Gallbladder Stone Treatment", href: "/gallbladder-stone-treatment/" },
  {
    label: "Laparoscopic and General Surgery",
    href: "/laparoscopic-and-general-surgery/",
  },
];

const FOOTER_LOCATIONS = [
  { label: "Best Urologist Near Moga", href: "/best-urologist-near-moga/" },
  { label: "Best Urologist in Srinagar", href: "/urologist-in-srinagar/" },
  { label: "Best Urologist Near Bathinda", href: "/best-urologist-near-bathinda/" },
  { label: "Best Urologist Near Patiala", href: "/best-urologist-near-patiala/" },
  { label: "Best Urologist Near Jagraon", href: "/best-urologist-near-jagraon/" },
];

export function SiteFooter() {
  return (
    <footer className="site-footer" id="siteFooter">
      <div aria-hidden="true" className="footer-top-accent" />
      <div className="container footer-container">
        <div className="footer-grid">
          {/* COLUMN 1: ABOUT US & SOCIAL */}
          <div className="footer-col footer-col-about">
            <div className="footer-brand">
              <Link
                aria-label="Khosla Stone Kidney & Surgical Centre"
                className="footer-logo-link"
                href="/"
              >
                <img
                  alt="Khosla Stone Kidney & Surgical Centre"
                  className="footer-logo"
                  height={62}
                  loading="lazy"
                  src="/assets/images/logo/logo-khosla.webp"
                  width={210}
                />
              </Link>
            </div>
            <p className="footer-about-text">
              Our goal is to deliver quality of care in a courteous, respectful, and
              compassionate manner. We hope you will allow us to care for you and
              strive to be the first and best choice for your family healthcare.
            </p>
            <div className="footer-social-wrap">
              <span className="social-label">Connect With Us</span>
              <div className="social-icons">
                <a
                  aria-label="Facebook"
                  className="social-btn social-facebook"
                  href="https://www.facebook.com/Khosla.Stone.Kidney.Centre"
                  rel="noopener noreferrer"
                  target="_blank"
                  title="Facebook"
                >
                  <svg aria-hidden="true" fill="currentColor" height="18" viewBox="0 0 24 24" width="18">
                    <path d="M22 12c0-5.523-4.477-10-10-10S2 6.477 2 12c0 4.991 3.657 9.128 8.438 9.878v-6.987h-2.54V12h2.54V9.797c0-2.506 1.492-3.89 3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.243 0-1.63.771-1.63 1.562V12h2.773l-.443 2.89h-2.33v6.988C18.343 21.128 22 16.991 22 12z" />
                  </svg>
                </a>
                <a
                  aria-label="Instagram"
                  className="social-btn social-instagram"
                  href="https://www.instagram.com/khoslastonekidney"
                  rel="noopener noreferrer"
                  target="_blank"
                  title="Instagram"
                >
                  <svg
                    aria-hidden="true"
                    fill="none"
                    height="18"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    viewBox="0 0 24 24"
                    width="18"
                  >
                    <rect height="20" rx="5" ry="5" width="20" x="2" y="2" />
                    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                    <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
                  </svg>
                </a>
                <a
                  aria-label="YouTube"
                  className="social-btn social-youtube"
                  href="https://www.youtube.com/@khoslastonekidney"
                  rel="noopener noreferrer"
                  target="_blank"
                  title="YouTube"
                >
                  <svg aria-hidden="true" fill="currentColor" height="18" viewBox="0 0 24 24" width="18">
                    <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
                  </svg>
                </a>
                <a
                  aria-label="Twitter"
                  className="social-btn social-twitter"
                  href="https://twitter.com/khosla_stone"
                  rel="noopener noreferrer"
                  target="_blank"
                  title="Twitter"
                >
                  <svg aria-hidden="true" fill="currentColor" height="18" viewBox="0 0 24 24" width="18">
                    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                  </svg>
                </a>
                <a
                  aria-label="Pinterest"
                  className="social-btn social-pinterest"
                  href="https://in.pinterest.com/khoslastone/"
                  rel="noopener noreferrer"
                  target="_blank"
                  title="Pinterest"
                >
                  <svg aria-hidden="true" fill="currentColor" height="18" viewBox="0 0 24 24" width="18">
                    <path d="M12 0C5.373 0 0 5.372 0 12c0 5.084 3.163 9.426 7.627 11.174-.105-.949-.2-2.405.042-3.441.218-.937 1.407-5.965 1.407-5.965s-.359-.719-.359-1.782c0-1.668.967-2.914 2.171-2.914 1.023 0 1.518.769 1.518 1.69 0 1.029-.655 2.568-.994 3.995-.283 1.194.599 2.169 1.777 2.169 2.133 0 3.772-2.249 3.772-5.495 0-2.873-2.064-4.882-5.012-4.882-3.414 0-5.418 2.561-5.418 5.207 0 1.031.397 2.138.893 2.738.098.119.112.224.083.345-.09.375-.291 1.199-.332 1.357-.053.22-.174.267-.402.161-1.499-.698-2.436-2.889-2.436-4.649 0-3.785 2.75-7.262 7.929-7.262 4.163 0 7.398 2.967 7.398 6.931 0 4.136-2.607 7.464-6.227 7.464-1.216 0-2.359-.631-2.75-1.378l-.748 2.853c-.271 1.043-1.002 2.35-1.492 3.146C9.57 23.812 10.763 24 12 24c6.627 0 12-5.373 12-12 0-6.628-5.373-12-12-12z" />
                  </svg>
                </a>
              </div>
            </div>
          </div>

          {/* COLUMN 2: SERVICES */}
          <div className="footer-col footer-col-services">
            <h3 className="footer-heading">Services</h3>
            <ul className="footer-link-list">
              {FOOTER_SERVICES.map((item) => (
                <li key={item.href}>
                  <Link className="footer-link" href={item.href}>
                    <span aria-hidden="true" className="footer-bullet">
                      ›
                    </span>
                    <span>{item.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* COLUMN 3: LOCATIONS */}
          <div className="footer-col footer-col-locations">
            <h3 className="footer-heading">Locations</h3>
            <ul className="footer-link-list">
              {FOOTER_LOCATIONS.map((item) => (
                <li key={item.href}>
                  <Link className="footer-link" href={item.href}>
                    <span aria-hidden="true" className="footer-bullet">
                      ›
                    </span>
                    <span>{item.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
            <div className="footer-regional-note">
              <span aria-hidden="true" className="note-icon">
                <svg
                  fill="none"
                  height="14"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                  width="14"
                >
                  <circle cx="12" cy="12" r="10" />
                  <line x1="2" x2="22" y1="12" y2="12" />
                  <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
                </svg>
              </span>
              <span>
                Serving patients across Punjab, Jammu &amp; Kashmir and Northern India.
              </span>
            </div>
          </div>

          {/* COLUMN 4: OPENING HOURS */}
          <div className="footer-col footer-col-hours">
            <h3 className="footer-heading">Opening Hours</h3>
            <div className="hours-card">
              <div className="hours-row">
                <span className="hours-day">Mon - Sat:</span>
                <span className="hours-time">9:00 AM - 2:00 PM</span>
              </div>
              <div className="hours-row">
                <span className="hours-day">After 2:00 PM:</span>
                <span className="hours-time">After 2:00 PM by Appointment Only</span>
              </div>
              <div className="hours-row">
                <span className="hours-day">Sunday:</span>
                <span className="hours-time">Sunday by Appointment Only till 1 PM</span>
              </div>
              <div className="emergency-badge">
                <div className="emergency-badge-header">
                  <span aria-hidden="true" className="emergency-pulse" />
                  <span className="emergency-title">Emergency Availability</span>
                </div>
                <p className="emergency-status">Emergency 24 hours</p>
                <span className="emergency-sub">
                  Round-the-clock emergency surgical care
                </span>
              </div>
            </div>
          </div>

          {/* COLUMN 5: CONTACT US */}
          <div className="footer-col footer-col-contact">
            <h3 className="footer-heading">Contact Us</h3>
            <ul className="contact-list">
              <li className="contact-item">
                <span aria-hidden="true" className="contact-icon">
                  <svg
                    fill="none"
                    height="18"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    viewBox="0 0 24 24"
                    width="18"
                  >
                    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                    <circle cx="12" cy="10" r="3" />
                  </svg>
                </span>
                <div className="contact-detail">
                  <span className="contact-label">Hospital Address:</span>
                  <address className="contact-address">
                    451, Khosla Hospital, Near Char Khamba Chowk, Model Town,
                    Ludhiana-141002
                  </address>
                </div>
              </li>
              <li className="contact-item">
                <span aria-hidden="true" className="contact-icon">
                  <svg
                    fill="none"
                    height="18"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    viewBox="0 0 24 24"
                    width="18"
                  >
                    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
                  </svg>
                </span>
                <div className="contact-detail">
                  <span className="contact-label">Call Us Now:</span>
                  <a className="contact-link" href="tel:+919815825257">
                    +91-98158-25257
                  </a>
                </div>
              </li>
              <li className="contact-item helpline-item">
                <span aria-hidden="true" className="contact-icon helpline-icon-wrap">
                  <svg
                    fill="none"
                    height="18"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    viewBox="0 0 24 24"
                    width="18"
                  >
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                  </svg>
                </span>
                <div className="contact-detail">
                  <span className="contact-label">Surgical Helpline:</span>
                  <a className="contact-link helpline-link" href="tel:+919878027290">
                    +91-98780-27290
                  </a>
                </div>
              </li>
              <li className="contact-item">
                <span aria-hidden="true" className="contact-icon">
                  <svg
                    fill="none"
                    height="18"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    viewBox="0 0 24 24"
                    width="18"
                  >
                    <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
                    <polyline points="22,6 12,13 2,6" />
                  </svg>
                </span>
                <div className="contact-detail">
                  <span className="contact-label">Email:</span>
                  <a
                    className="contact-link email-link"
                    href="mailto:khosladeepika@rocketmail.com"
                  >
                    khosladeepika@rocketmail.com
                  </a>
                </div>
              </li>
            </ul>
          </div>
        </div>
      </div>

      <div className="footer-bottom">
        <div className="container footer-bottom-container">
          <p className="copyright-text">
            © 2026 Khosla Stone Kidney &amp; Surgical Centre. All Rights Reserved.
          </p>
          <p className="copyright-text">
            Designed and Developed by Flymedia Technology
          </p>
          <div className="footer-bottom-meta">
            <Link className="footer-meta-text" href="/privacy-policy/" style={{ textDecoration: "underline" }}>
              Privacy Policy
            </Link>
            <span aria-hidden="true" className="footer-meta-divider">
              •
            </span>
            <span className="footer-meta-pill">NABH Pre-Accredited</span>
            <span aria-hidden="true" className="footer-meta-divider">
              •
            </span>
            <span className="footer-meta-text">Model Town, Ludhiana</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
