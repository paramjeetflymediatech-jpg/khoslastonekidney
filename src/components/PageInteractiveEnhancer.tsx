"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { normalizeIndianMobile } from "@/lib/phone";

const STATIC_EXT_RE =
  /\.(?:pdf|png|jpe?g|webp|gif|svg|ico|avif|mp4|webm|zip|docx?|xlsx?|css|js)$/i;

interface TurnstileApi {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      theme?: "light" | "dark" | "auto";
      callback?: (token: string) => void;
      "expired-callback"?: () => void;
      "error-callback"?: () => void;
    }
  ) => string;
  getResponse?: (widgetId?: string) => string;
  reset: (widgetId?: string) => void;
  remove: (widgetId: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let turnstileScriptPromise: Promise<TurnstileApi | null> | null = null;

function loadTurnstileScript(): Promise<TurnstileApi | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (turnstileScriptPromise) return turnstileScriptPromise;

  turnstileScriptPromise = new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[data-khosla-turnstile="1"]'
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(window.turnstile || null), {
        once: true,
      });
      existing.addEventListener("error", () => resolve(null), { once: true });
      return;
    }

    const script = document.createElement("script");
    script.src =
      "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.defer = true;
    script.setAttribute("data-khosla-turnstile", "1");
    script.onload = () => resolve(window.turnstile || null);
    script.onerror = () => {
      turnstileScriptPromise = null;
      resolve(null);
    };
    document.head.appendChild(script);
  });

  return turnstileScriptPromise;
}

export function PageInteractiveEnhancer({
  turnstileEnabled = true,
  turnstileSiteKey = "",
}: {
  turnstileEnabled?: boolean;
  turnstileSiteKey?: string;
} = {}) {
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    let isDisposed = false;
    const cleanups: Array<() => void> = [];
    const root = document.querySelector(".page-content-root");
    if (!root) return;

    // 0. SPA Navigation Interceptor for internal links inside static/imported HTML
    const onRootClick = (e: Event) => {
      const mouseEvent = e as MouseEvent;
      if (
        mouseEvent.defaultPrevented ||
        mouseEvent.button !== 0 ||
        mouseEvent.metaKey ||
        mouseEvent.ctrlKey ||
        mouseEvent.shiftKey ||
        mouseEvent.altKey
      ) {
        return;
      }

      const target = mouseEvent.target as HTMLElement | null;
      const anchor = target?.closest("a");
      if (!anchor) return;

      const href = anchor.getAttribute("href");
      if (
        !href ||
        href.startsWith("#") ||
        href.startsWith("mailto:") ||
        href.startsWith("tel:") ||
        href.startsWith("javascript:") ||
        anchor.hasAttribute("download") ||
        anchor.getAttribute("target") === "_blank" ||
        anchor.classList.contains("play-video-trigger")
      ) {
        return;
      }

      try {
        const parsed = new URL(href, window.location.origin);
        if (
          parsed.origin !== window.location.origin &&
          !parsed.hostname.endsWith("khoslastonekidney.com")
        ) {
          return;
        }
        if (STATIC_EXT_RE.test(parsed.pathname)) {
          return;
        }

        mouseEvent.preventDefault();
        const dest = `${parsed.pathname}${parsed.search}${parsed.hash}`;
        router.push(dest);
      } catch {
        // let browser handle malformed href
      }
    };

    root.addEventListener("click", onRootClick);
    cleanups.push(() => root.removeEventListener("click", onRootClick));

    // 1. Universal Mouse-Tracking Spotlight Engine
    root.querySelectorAll<HTMLElement>(".hsp-spotlight-area").forEach((area) => {
      const onMove = (e: MouseEvent) => {
        const rect = area.getBoundingClientRect();
        area.style.setProperty("--mouse-x", `${e.clientX - rect.left}px`);
        area.style.setProperty("--mouse-y", `${e.clientY - rect.top}px`);
      };
      area.addEventListener("mousemove", onMove);
      cleanups.push(() => area.removeEventListener("mousemove", onMove));
    });

    // 2. Hero Carousel
    const slides = Array.from(root.querySelectorAll<HTMLElement>(".hsp-slide"));
    const dotsContainer = root.querySelector<HTMLElement>("#carouselDots");
    const prevBtn = root.querySelector<HTMLElement>("#carouselPrev");
    const nextBtn = root.querySelector<HTMLElement>("#carouselNext");
    if (slides.length > 0 && dotsContainer) {
      let currentIndex = 0;
      let autoPlayTimer: ReturnType<typeof setInterval> | null = null;
      dotsContainer.innerHTML = "";

      const dots: HTMLElement[] = slides.map((_, idx) => {
        const dot = document.createElement("button");
        dot.type = "button";
        dot.className = idx === 0 ? "hsp-dot active" : "hsp-dot";
        dot.setAttribute("aria-label", `Go to slide ${idx + 1}`);
        dotsContainer.appendChild(dot);
        return dot;
      });

      const goToSlide = (index: number) => {
        slides[currentIndex]?.classList.remove("active");
        dots[currentIndex]?.classList.remove("active");
        currentIndex = (index + slides.length) % slides.length;
        slides[currentIndex]?.classList.add("active");
        dots[currentIndex]?.classList.add("active");
      };

      const startAutoPlay = () => {
        if (autoPlayTimer) clearInterval(autoPlayTimer);
        autoPlayTimer = setInterval(() => goToSlide(currentIndex + 1), 5000);
      };

      const resetAutoPlay = () => {
        if (autoPlayTimer) clearInterval(autoPlayTimer);
        startAutoPlay();
      };

      dots.forEach((dot, idx) => {
        const handler = () => {
          goToSlide(idx);
          resetAutoPlay();
        };
        dot.addEventListener("click", handler);
        cleanups.push(() => dot.removeEventListener("click", handler));
      });

      if (nextBtn) {
        const onNext = () => {
          goToSlide(currentIndex + 1);
          resetAutoPlay();
        };
        nextBtn.addEventListener("click", onNext);
        cleanups.push(() => nextBtn.removeEventListener("click", onNext));
      }

      if (prevBtn) {
        const onPrev = () => {
          goToSlide(currentIndex - 1);
          resetAutoPlay();
        };
        prevBtn.addEventListener("click", onPrev);
        cleanups.push(() => prevBtn.removeEventListener("click", onPrev));
      }

      const carouselEl = root.querySelector<HTMLElement>("#heroCarousel");
      if (carouselEl) {
        const onEnter = () => {
          if (autoPlayTimer) clearInterval(autoPlayTimer);
        };
        const onLeave = () => startAutoPlay();
        carouselEl.addEventListener("mouseenter", onEnter);
        carouselEl.addEventListener("mouseleave", onLeave);
        cleanups.push(() => {
          carouselEl.removeEventListener("mouseenter", onEnter);
          carouselEl.removeEventListener("mouseleave", onLeave);
        });
      }

      startAutoPlay();
      cleanups.push(() => {
        if (autoPlayTimer) clearInterval(autoPlayTimer);
      });
    }

    // 3. Centres of Surgical Distinction Split-Stage Controller
    const navItems = Array.from(root.querySelectorAll<HTMLElement>(".hsp-stage-nav-item"));
    const screenItems = Array.from(root.querySelectorAll<HTMLElement>(".hsp-screen-item"));
    if (navItems.length > 0 && screenItems.length > 0) {
      let stageTimer: ReturnType<typeof setInterval> | null = null;
      let activeNavIndex = 0;

      const activateStage = (index: number) => {
        navItems.forEach((n) => n.classList.remove("active"));
        screenItems.forEach((s) => s.classList.remove("active"));
        activeNavIndex = index;
        const targetId = navItems[index]?.getAttribute("data-target");
        navItems[index]?.classList.add("active");
        if (targetId) {
          root.querySelector(`#${CSS.escape(targetId)}`)?.classList.add("active");
        }
      };

      const startStageAuto = () => {
        if (stageTimer) clearInterval(stageTimer);
        stageTimer = setInterval(() => {
          activateStage((activeNavIndex + 1) % navItems.length);
        }, 6000);
      };

      navItems.forEach((item, index) => {
        const onHoverOrClick = () => {
          activateStage(index);
          if (stageTimer) clearInterval(stageTimer);
        };
        item.addEventListener("mouseenter", onHoverOrClick);
        item.addEventListener("click", onHoverOrClick);
        cleanups.push(() => {
          item.removeEventListener("mouseenter", onHoverOrClick);
          item.removeEventListener("click", onHoverOrClick);
        });
      });

      const stageSection = root.querySelector<HTMLElement>(".hsp-stage-section");
      if (stageSection) {
        const onEnter = () => {
          if (stageTimer) clearInterval(stageTimer);
        };
        const onLeave = () => startStageAuto();
        stageSection.addEventListener("mouseenter", onEnter);
        stageSection.addEventListener("mouseleave", onLeave);
        cleanups.push(() => {
          stageSection.removeEventListener("mouseenter", onEnter);
          stageSection.removeEventListener("mouseleave", onLeave);
        });
      }

      startStageAuto();
      cleanups.push(() => {
        if (stageTimer) clearInterval(stageTimer);
      });
    }

    // 4. Clinical Trajectory Interactive Stage Showcase
    const pills = Array.from(root.querySelectorAll<HTMLElement>(".stage-nav-pill"));
    const trajSlides = Array.from(root.querySelectorAll<HTMLElement>(".trajectory-slide"));
    const narratives = Array.from(root.querySelectorAll<HTMLElement>(".narrative-content-slot"));
    if (pills.length > 0 && trajSlides.length > 0) {
      const stageStatuses: Record<number, string> = {
        1: "Real-Time Diagnostic Localization",
        2: "Endourological Access Evaluation",
        3: "Holmium Laser Lithotripsy Active",
        4: "Complete Clearance & Restoration",
      };
      const liveStatus = root.querySelector<HTMLElement>("#trajectoryLiveStatus");
      const stepIndicator = root.querySelector<HTMLElement>("#trajectoryStepIndicator");
      const trajPrev = root.querySelector<HTMLElement>("#trajectoryPrevBtn");
      const trajNext = root.querySelector<HTMLElement>("#trajectoryNextBtn");
      const trajSection = root.querySelector<HTMLElement>("#precisionStory");

      let currentPhase = 1;
      let isPaused = false;
      const totalPhases = pills.length;

      const goToPhase = (phaseNum: number) => {
        currentPhase = phaseNum;
        pills.forEach((pill) => {
          const p = parseInt(pill.dataset.phase || "0", 10);
          const isActive = p === phaseNum;
          pill.classList.toggle("is-active", isActive);
          pill.setAttribute("aria-selected", String(isActive));
        });
        trajSlides.forEach((slide) => {
          const s = parseInt(slide.dataset.slide || "0", 10);
          slide.classList.toggle("is-active", s === phaseNum);
        });
        narratives.forEach((narrative) => {
          const n = parseInt(narrative.dataset.narrative || "0", 10);
          narrative.classList.toggle("is-active", n === phaseNum);
        });
        if (liveStatus && stageStatuses[phaseNum]) {
          liveStatus.textContent = stageStatuses[phaseNum];
        }
        if (stepIndicator) {
          stepIndicator.textContent = `Phase ${phaseNum} of ${totalPhases}`;
        }
      };

      pills.forEach((pill) => {
        const onClick = () => {
          const phase = parseInt(pill.dataset.phase || "0", 10);
          if (phase) goToPhase(phase);
        };
        pill.addEventListener("click", onClick);
        cleanups.push(() => pill.removeEventListener("click", onClick));
      });

      if (trajPrev) {
        const onPrev = () => goToPhase(currentPhase === 1 ? totalPhases : currentPhase - 1);
        trajPrev.addEventListener("click", onPrev);
        cleanups.push(() => trajPrev.removeEventListener("click", onPrev));
      }
      if (trajNext) {
        const onNext = () => goToPhase(currentPhase === totalPhases ? 1 : currentPhase + 1);
        trajNext.addEventListener("click", onNext);
        cleanups.push(() => trajNext.removeEventListener("click", onNext));
      }

      if (trajSection) {
        const pause = () => { isPaused = true; };
        const resume = () => { isPaused = false; };
        trajSection.addEventListener("mouseenter", pause);
        trajSection.addEventListener("mouseleave", resume);
        trajSection.addEventListener("focusin", pause);
        trajSection.addEventListener("focusout", resume);
        cleanups.push(() => {
          trajSection.removeEventListener("mouseenter", pause);
          trajSection.removeEventListener("mouseleave", resume);
          trajSection.removeEventListener("focusin", pause);
          trajSection.removeEventListener("focusout", resume);
        });
      }

      goToPhase(1);
      const trajTimer = setInterval(() => {
        if (!isPaused) {
          goToPhase(currentPhase >= totalPhases ? 1 : currentPhase + 1);
        }
      }, 5500);
      cleanups.push(() => clearInterval(trajTimer));
    }

    // 5. Surgical Spectrum Modality Filter
    const spectrumBtns = Array.from(root.querySelectorAll<HTMLElement>(".spectrum-filter-btn"));
    const spectrumCards = Array.from(root.querySelectorAll<HTMLElement>(".spectrum-card"));
    if (spectrumBtns.length > 0 && spectrumCards.length > 0) {
      spectrumBtns.forEach((btn) => {
        const onClick = () => {
          spectrumBtns.forEach((b) => b.classList.remove("is-active"));
          btn.classList.add("is-active");
          const filter = btn.dataset.filter;
          spectrumCards.forEach((card) => {
            const matches = filter === "all" || card.dataset.category === filter;
            if (matches) {
              card.style.display = "flex";
              requestAnimationFrame(() => {
                card.style.opacity = "1";
                card.style.transform = "translateY(0)";
              });
            } else {
              card.style.opacity = "0";
              card.style.transform = "translateY(10px)";
              setTimeout(() => {
                if (card.style.opacity === "0") card.style.display = "none";
              }, 200);
            }
          });
        };
        btn.addEventListener("click", onClick);
        cleanups.push(() => btn.removeEventListener("click", onClick));
      });
    }

    // 6. Verified Patient Reviews Carousel
    const testiSlides = Array.from(root.querySelectorAll<HTMLElement>(".hsp-testi-slide"));
    const testiDotsWrap = root.querySelector<HTMLElement>("#testiDots");
    const testiPrev = root.querySelector<HTMLElement>("#testiPrevBtn");
    const testiNext = root.querySelector<HTMLElement>("#testiNextBtn");
    if (testiSlides.length > 0 && testiDotsWrap) {
      let currentTestiIdx = 0;
      let testiAutoTimer: ReturnType<typeof setInterval> | null = null;
      testiDotsWrap.innerHTML = "";

      const tDots: HTMLElement[] = testiSlides.map((_, idx) => {
        const dot = document.createElement("button");
        dot.type = "button";
        dot.className = idx === 0 ? "hsp-testi-dot active" : "hsp-testi-dot";
        dot.setAttribute("aria-label", `Go to review ${idx + 1}`);
        testiDotsWrap.appendChild(dot);
        return dot;
      });

      const goTesti = (idx: number) => {
        testiSlides[currentTestiIdx]?.classList.remove("active");
        tDots[currentTestiIdx]?.classList.remove("active");
        currentTestiIdx = (idx + testiSlides.length) % testiSlides.length;
        testiSlides[currentTestiIdx]?.classList.add("active");
        tDots[currentTestiIdx]?.classList.add("active");
      };

      const startTestiAuto = () => {
        if (testiAutoTimer) clearInterval(testiAutoTimer);
        testiAutoTimer = setInterval(() => goTesti(currentTestiIdx + 1), 5500);
      };

      const resetTestiAuto = () => {
        if (testiAutoTimer) clearInterval(testiAutoTimer);
        startTestiAuto();
      };

      tDots.forEach((dot, idx) => {
        const onDot = () => {
          goTesti(idx);
          resetTestiAuto();
        };
        dot.addEventListener("click", onDot);
        cleanups.push(() => dot.removeEventListener("click", onDot));
      });

      if (testiNext) {
        const onNext = () => {
          goTesti(currentTestiIdx + 1);
          resetTestiAuto();
        };
        testiNext.addEventListener("click", onNext);
        cleanups.push(() => testiNext.removeEventListener("click", onNext));
      }
      if (testiPrev) {
        const onPrev = () => {
          goTesti(currentTestiIdx - 1);
          resetTestiAuto();
        };
        testiPrev.addEventListener("click", onPrev);
        cleanups.push(() => testiPrev.removeEventListener("click", onPrev));
      }

      const testiBox = root.querySelector<HTMLElement>(".hsp-testi-dark-box");
      if (testiBox) {
        const onEnter = () => {
          if (testiAutoTimer) clearInterval(testiAutoTimer);
        };
        const onLeave = () => startTestiAuto();
        testiBox.addEventListener("mouseenter", onEnter);
        testiBox.addEventListener("mouseleave", onLeave);
        cleanups.push(() => {
          testiBox.removeEventListener("mouseenter", onEnter);
          testiBox.removeEventListener("mouseleave", onLeave);
        });
      }

      startTestiAuto();
      cleanups.push(() => {
        if (testiAutoTimer) clearInterval(testiAutoTimer);
      });
    }

    // 7. Hero Depth Parallax (respects prefers-reduced-motion)
    const heroCard = root.querySelector<HTMLElement>("#heroVisualCard");
    if (
      heroCard &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      let ticking = false;
      const onScroll = () => {
        if (!ticking && window.scrollY < 800) {
          requestAnimationFrame(() => {
            const y = window.scrollY;
            heroCard.style.transform = `translateY(${y * 0.08}px) scale(${1 - y * 0.00015})`;
            ticking = false;
          });
          ticking = true;
        }
      };
      window.addEventListener("scroll", onScroll, { passive: true });
      cleanups.push(() => window.removeEventListener("scroll", onScroll));
    }

    // 8. Unified FAQ Accordions (Homepage, Specialties, Locations)
    const faqConfigs = [
      { btnSel: ".hsp-faq-btn", cardSel: ".hsp-faq-card", singleOpen: false },
      { btnSel: ".rirs-faq-question-btn", cardSel: ".rirs-faq-card", singleOpen: true },
      { btnSel: ".pcnl-faq-question-btn", cardSel: ".pcnl-faq-card", singleOpen: true },
      { btnSel: ".gb-faq-question-btn", cardSel: ".gb-faq-card", singleOpen: true },
      { btnSel: ".loc-faq-question", cardSel: ".loc-faq-item", singleOpen: true },
    ];

    faqConfigs.forEach(({ btnSel, cardSel, singleOpen }) => {
      const btns = Array.from(root.querySelectorAll<HTMLButtonElement>(btnSel));
      btns.forEach((btn) => {
        const card = btn.closest(cardSel) || btn.parentElement;
        if (!card) return;
        const onToggle = () => {
          const isActive = card.classList.contains("active");
          if (singleOpen) {
            root.querySelectorAll(cardSel).forEach((c) => {
              c.classList.remove("active");
              c.querySelector(btnSel)?.setAttribute("aria-expanded", "false");
            });
          }
          const nextState = !isActive;
          card.classList.toggle("active", nextState);
          btn.setAttribute("aria-expanded", String(nextState));
        };
        btn.addEventListener("click", onToggle);
        cleanups.push(() => btn.removeEventListener("click", onToggle));
      });
    });

    // 9. Video Gallery Modal & Category Filtering (/video/)
    const vgModal = root.querySelector<HTMLElement>("#vgModal");
    const vgModalClose = root.querySelector<HTMLButtonElement>("#vgModalClose");
    const vgIframe = root.querySelector<HTMLIFrameElement>("#vgIframe");
    const vgModalTitle = root.querySelector<HTMLElement>("#vgModalTitle");
    const vgTriggers = Array.from(root.querySelectorAll<HTMLElement>(".play-video-trigger"));
    if (vgModal && vgIframe && vgModalTitle && vgTriggers.length > 0) {
      let lastFocused: HTMLElement | null = null;
      const YT_ALLOW_POLICY =
        "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";

      // Ensure YouTube receives the page origin referrer even if upstream HTTP headers
      // include Referrer-Policy: same-origin (prevents YouTube Error 153).
      vgIframe.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
      vgIframe.referrerPolicy = "strict-origin-when-cross-origin";
      vgIframe.setAttribute("allow", YT_ALLOW_POLICY);
      if (!vgIframe.getAttribute("src")) {
        vgIframe.src = "about:blank";
      }

      const closeModal = () => {
        vgModal.classList.remove("active");
        vgModal.setAttribute("aria-hidden", "true");
        vgIframe.src = "about:blank";
        lastFocused?.focus();
      };

      vgTriggers.forEach((trigger) => {
        const onClick = (e: Event) => {
          e.preventDefault();
          const ytId = trigger.getAttribute("data-yt");
          const title = trigger.getAttribute("data-title") || "Hospital Surgical Video";
          if (ytId) {
            lastFocused = trigger;
            vgIframe.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
            vgIframe.referrerPolicy = "strict-origin-when-cross-origin";
            vgIframe.setAttribute("allow", YT_ALLOW_POLICY);
            vgIframe.src = `https://www.youtube-nocookie.com/embed/${ytId}?autoplay=1&rel=0`;
            vgModalTitle.textContent = title;
            vgModal.classList.add("active");
            vgModal.setAttribute("aria-hidden", "false");
            vgModalClose?.focus();
          }
        };
        trigger.addEventListener("click", onClick);
        cleanups.push(() => trigger.removeEventListener("click", onClick));
      });

      if (vgModalClose) {
        vgModalClose.addEventListener("click", closeModal);
        cleanups.push(() => vgModalClose.removeEventListener("click", closeModal));
      }

      const onBackdropClick = (e: MouseEvent) => {
        if (e.target === vgModal) closeModal();
      };
      const onEsc = (e: KeyboardEvent) => {
        if (e.key === "Escape" && vgModal.classList.contains("active")) {
          closeModal();
        }
      };
      vgModal.addEventListener("click", onBackdropClick);
      document.addEventListener("keydown", onEsc);
      cleanups.push(() => {
        vgModal.removeEventListener("click", onBackdropClick);
        document.removeEventListener("keydown", onEsc);
      });
    }

    const vgFilterBtns = Array.from(root.querySelectorAll<HTMLElement>(".vg-cat-btn"));
    const vgCards = Array.from(root.querySelectorAll<HTMLElement>(".vg-video-card"));
    const vgCounter = root.querySelector<HTMLElement>("#vgCounterText");
    if (vgFilterBtns.length > 0 && vgCards.length > 0) {
      vgFilterBtns.forEach((btn) => {
        const onFilter = () => {
          vgFilterBtns.forEach((b) => b.classList.remove("active"));
          btn.classList.add("active");
          const val = btn.getAttribute("data-filter");
          let count = 0;
          vgCards.forEach((card) => {
            const match = val === "All" || card.getAttribute("data-category") === val;
            card.style.display = match ? "flex" : "none";
            if (match) count++;
          });
          if (vgCounter) vgCounter.textContent = `Showing ${count} clinical videos`;
        };
        btn.addEventListener("click", onFilter);
        cleanups.push(() => btn.removeEventListener("click", onFilter));
      });
    }

    // 9b. Push structured conversion events (phone_click, whatsapp_click) to GTM dataLayer
    const pushDataLayerEvent = (payload: Record<string, string>) => {
      if (typeof window === "undefined") return;
      const win = window as Window & { dataLayer?: Array<Record<string, unknown>> };
      win.dataLayer = win.dataLayer || [];
      win.dataLayer.push({
        page_path: window.location.pathname,
        ...payload,
      });
    };

    const onGlobalConversionClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      const anchor = target?.closest?.("a");
      if (!anchor) return;
      const href = (anchor.getAttribute("href") || "").trim();
      if (href.toLowerCase().startsWith("tel:")) {
        pushDataLayerEvent({
          event: "phone_click",
          phone_number: href.slice(4),
        });
      } else if (
        /wa\.me|api\.whatsapp\.com|whatsapp/i.test(href) ||
        anchor.classList.contains("whatsapp-float")
      ) {
        pushDataLayerEvent({
          event: "whatsapp_click",
          link_url: href,
        });
      }
    };
    document.addEventListener("click", onGlobalConversionClick);
    cleanups.push(() => document.removeEventListener("click", onGlobalConversionClick));

    // 10. Cloudflare Turnstile + Inquiry, Contact, and Appointment Forms
    const turnstileContainers = Array.from(
      root.querySelectorAll<HTMLElement>(".cf-turnstile")
    );
    const renderedWidgetIds = new Map<HTMLElement, string>();
    const verifiedTokens = new WeakMap<HTMLElement, string>();
    const erroredWidgets = new WeakSet<HTMLElement>();

    if (!turnstileEnabled) {
      root
        .querySelectorAll<HTMLElement>(
          ".cf-turnstile-wrap, .bk-turnstile-wrap, .cf-turnstile"
        )
        .forEach((el) => {
          el.style.display = "none";
        });
    } else if (turnstileContainers.length > 0) {
      loadTurnstileScript().then((ts) => {
        if (!ts || isDisposed) return;
        turnstileContainers.forEach((container) => {
          const sitekey = (
            turnstileSiteKey ||
            container.getAttribute("data-sitekey") ||
            ""
          ).trim();
          if (!sitekey) return;
          const rawTheme = container.getAttribute("data-theme");
          const theme: "light" | "dark" | "auto" =
            rawTheme === "dark" || rawTheme === "auto" ? rawTheme : "light";

          container.innerHTML = "";
          try {
            let widgetId = "";
            widgetId = ts.render(container, {
              sitekey,
              theme,
              callback: (token: string) => {
                erroredWidgets.delete(container);
                if (token) verifiedTokens.set(container, token);
              },
              "expired-callback": () => {
                verifiedTokens.delete(container);
                if (widgetId) {
                  try {
                    ts.reset(widgetId);
                  } catch {
                    // ignore reset error on unmount
                  }
                }
              },
              "error-callback": () => {
                verifiedTokens.delete(container);
                erroredWidgets.add(container);
              },
            });
            renderedWidgetIds.set(container, widgetId);
          } catch {
            erroredWidgets.add(container);
          }
        });
      });

      cleanups.push(() => {
        renderedWidgetIds.forEach((widgetId, container) => {
          try {
            window.turnstile?.remove(widgetId);
          } catch {
            // ignore cleanup errors
          }
          container.innerHTML = "";
        });
        renderedWidgetIds.clear();
      });
    }

    const forms = Array.from(
      root.querySelectorAll<HTMLFormElement>(
        "#appointmentForm, #mainContactForm, #locInquiryForm"
      )
    );
    forms.forEach((form) => {
      // Disable native HTML5 blocking popups so custom normalization & field-specific errors always run
      form.noValidate = true;

      const formMountPerf =
        typeof performance !== "undefined" ? performance.now() : 0;
      const now = new Date();
      const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
        2,
        "0"
      )}-${String(now.getDate()).padStart(2, "0")}`;

      const statusBox =
        form.querySelector<HTMLElement>("#bkStatusAlert, #mainFormStatus, #locFormStatus") ||
        root.querySelector<HTMLElement>("#bkStatusAlert, #mainFormStatus, #locFormStatus");
      const submitBtn = form.querySelector<HTMLButtonElement>('button[type="submit"]');
      const originalBtnHtml = submitBtn?.innerHTML || "Submit";

      if (statusBox) {
        statusBox.setAttribute("role", "status");
        statusBox.setAttribute("aria-live", "polite");
      }

      // Normalize restrictive legacy HTML input constraints that reject valid data
      form
        .querySelectorAll<HTMLInputElement>('input[name="phone"], input[type="tel"]')
        .forEach((tel) => {
          tel.removeAttribute("pattern");
          tel.removeAttribute("minlength");
          tel.maxLength = 20;
        });
      form
        .querySelectorAll<HTMLInputElement>('input[name="name"]')
        .forEach((nameEl) => {
          if (nameEl.minLength > 2) nameEl.minLength = 2;
        });
      const dateInput = form.querySelector<HTMLInputElement>('input[type="date"]');
      if (dateInput) {
        dateInput.min = todayIso;
        if (!dateInput.value || dateInput.value < todayIso) {
          dateInput.value = todayIso;
          dateInput.defaultValue = todayIso;
        }
      }

      // Harden existing static honeypot inputs against browser autofill false-positives
      form
        .querySelectorAll<HTMLInputElement>(
          'input[name="website_url"], input[name="hospital_dept_hp"]'
        )
        .forEach((hp) => {
          hp.setAttribute("autocomplete", "new-password");
          hp.setAttribute("data-lpignore", "true");
          hp.setAttribute("data-1p-ignore", "true");
        });

      // Inject anti-bot honeypot without tempting password/address autofill
      if (!form.querySelector('input[name="ks_hp_website"]')) {
        const hpWrap = document.createElement("div");
        hpWrap.setAttribute("aria-hidden", "true");
        hpWrap.style.cssText =
          "position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;";
        hpWrap.innerHTML =
          '<input type="text" name="ks_hp_website" tabindex="-1" autocomplete="new-password" data-lpignore="true" data-1p-ignore="true" value="" />';
        form.appendChild(hpWrap);
        cleanups.push(() => hpWrap.remove());
      }

      // Ensure explicit privacy & DPDP consent notice/checkbox is present before submit
      let consentWrap = form.querySelector<HTMLElement>(".ks-consent-wrap");
      if (!consentWrap && submitBtn) {
        consentWrap = document.createElement("div");
        consentWrap.className = "ks-consent-wrap";
        consentWrap.style.margin = "12px 0 14px";
        consentWrap.style.fontSize = "13px";
        consentWrap.style.lineHeight = "1.5";
        consentWrap.style.color = "#334155";
        const consentId = `consent-${form.id || "form"}-${Math.random()
          .toString(36)
          .slice(2, 7)}`;
        consentWrap.innerHTML = `<label for="${consentId}" style="display:flex;align-items:flex-start;gap:8px;cursor:pointer;font-weight:500;"><input id="${consentId}" name="privacy_consent" type="checkbox" value="accepted" required style="margin-top:3px;width:16px;height:16px;flex-shrink:0;accent-color:#0f766e;" /><span>I consent to Khosla Stone Kidney &amp; Surgical Centre collecting and using my contact details and shared symptoms solely to schedule my consultation or respond to my inquiry, in accordance with our <a href="/privacy-policy/" style="color:#0f766e;font-weight:600;text-decoration:underline;">Privacy Policy</a>.</span></label>`;
        submitBtn.parentElement?.insertBefore(consentWrap, submitBtn);
        const insertedWrap = consentWrap;
        cleanups.push(() => insertedWrap.remove());
      }

      const HONEYPOT_NAMES = new Set([
        "ks_hp_website",
        "website_url",
        "hospital_dept_hp",
        "company_website",
      ]);

      const getFieldError = (
        el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
      ): string | null => {
        if (
          el.type === "hidden" ||
          el.disabled ||
          HONEYPOT_NAMES.has(el.name) ||
          el.name === "cf-turnstile-response"
        ) {
          return null;
        }

        if (el instanceof HTMLInputElement && el.type === "checkbox") {
          if (el.required && !el.checked) {
            return el.name === "privacy_consent"
              ? "Please tick the Privacy Policy consent checkbox before submitting."
              : "Please check the required confirmation box.";
          }
          return null;
        }

        if (el instanceof HTMLInputElement && el.type === "radio") {
          if (!el.checkValidity()) {
            return "Please select a preferred option.";
          }
          return null;
        }

        const rawVal = el.value || "";
        const val = rawVal.trim();
        if (
          (el instanceof HTMLInputElement &&
            el.type !== "date" &&
            el.type !== "checkbox" &&
            el.type !== "radio") ||
          el instanceof HTMLTextAreaElement
        ) {
          if (el.value !== val) el.value = val;
        }

        const fieldName = el.name.toLowerCase();

        if (fieldName.includes("phone") || el.type === "tel") {
          const normalized = normalizeIndianMobile(val);
          if (!normalized) {
            return "Please enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.";
          }
          return null;
        }

        if (fieldName === "name" || fieldName.includes("full_name")) {
          if (val.length < 2) {
            return "Please enter your full name (at least 2 characters).";
          }
          return null;
        }

        if (el.type === "email" || fieldName === "email") {
          if (el.required && !val) {
            return "Please enter your email address.";
          }
          if (val && !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(val)) {
            return "Please enter a valid email address (or leave it blank).";
          }
          return null;
        }

        if (el instanceof HTMLInputElement && el.type === "date") {
          if (el.required && !val) {
            return "Please select your preferred appointment date.";
          }
          if (val && el.min && val < el.min) {
            return "Please select today or an upcoming appointment date.";
          }
          return null;
        }

        if (el.required && !val) {
          if (fieldName === "city") return "Please enter your city or district.";
          if (fieldName === "message") return "Please describe your symptoms or query.";
          if (fieldName === "doctor") return "Please select a doctor.";
          if (fieldName === "service") return "Please select a department or treatment.";
          return "Please fill in all required fields.";
        }

        if (!el.checkValidity()) {
          return el.validationMessage || "Please check the highlighted field.";
        }

        return null;
      };

      const validateInput = (
        el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
      ): string | null => {
        const err = getFieldError(el);
        el.setAttribute("aria-invalid", err ? "true" : "false");
        return err;
      };

      const inputs = Array.from(
        form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
          "input, textarea, select"
        )
      );

      inputs.forEach((inp) => {
        const onBlur = () => {
          if (inp.value.trim()) validateInput(inp);
        };
        const onInput = () => {
          inp.setAttribute("aria-invalid", "false");
        };
        const onChange = () => {
          if (inp.type === "checkbox" || inp.type === "date" || inp.tagName === "SELECT") {
            validateInput(inp);
          }
        };
        inp.addEventListener("blur", onBlur);
        inp.addEventListener("input", onInput);
        inp.addEventListener("change", onChange);
        cleanups.push(() => {
          inp.removeEventListener("blur", onBlur);
          inp.removeEventListener("input", onInput);
          inp.removeEventListener("change", onChange);
        });
      });

      const resetFormTurnstile = () => {
        const tsContainer = form.querySelector<HTMLElement>(".cf-turnstile");
        if (!tsContainer) return;
        verifiedTokens.delete(tsContainer);
        const widgetId = renderedWidgetIds.get(tsContainer);
        if (widgetId) {
          try {
            window.turnstile?.reset(widgetId);
          } catch {
            // ignore
          }
        }
      };

      const onSubmit = async (e: Event) => {
        e.preventDefault();
        let firstInvalid: HTMLElement | null = null;
        let firstErrorMessage: string | null = null;

        for (const inp of inputs) {
          const err = validateInput(inp);
          if (err && !firstInvalid) {
            firstInvalid = inp;
            firstErrorMessage = err;
          }
        }

        if (firstInvalid) {
          firstInvalid.focus();
          if (statusBox) {
            statusBox.style.display = "block";
            statusBox.className =
              form.id === "appointmentForm"
                ? "bk-alert-box error"
                : "form-status-msg is-error";
            statusBox.textContent =
              firstErrorMessage ||
              "Please check the highlighted fields before submitting.";
            statusBox.scrollIntoView({ behavior: "smooth", block: "nearest" });
          }
          return;
        }

        const formTurnstileEl = form.querySelector<HTMLElement>(".cf-turnstile");
        const turnstileWidgetId = formTurnstileEl
          ? renderedWidgetIds.get(formTurnstileEl)
          : undefined;
        const turnstileResponseInput = form.querySelector<HTMLInputElement>(
          'input[name="cf-turnstile-response"]'
        );
        const turnstileToken = (
          (turnstileWidgetId && window.turnstile?.getResponse?.(turnstileWidgetId)) ||
          (formTurnstileEl && verifiedTokens.get(formTurnstileEl)) ||
          turnstileResponseInput?.value ||
          ""
        ).trim();
        if (
          turnstileEnabled &&
          formTurnstileEl &&
          turnstileWidgetId &&
          !turnstileToken
        ) {
          if (statusBox) {
            statusBox.style.display = "block";
            statusBox.className =
              form.id === "appointmentForm"
                ? "bk-alert-box error"
                : "form-status-msg is-error";
            statusBox.textContent = erroredWidgets.has(formTurnstileEl)
              ? "Cloudflare security check could not verify. Please reload the page or disable ad/tracker blockers and try again."
              : "Please complete the Cloudflare security check before submitting.";
            statusBox.scrollIntoView({ behavior: "smooth", block: "nearest" });
          }
          return;
        }

        const formData = new FormData(form);
        // Send cleaned 10-digit Indian mobile number & monotonic client elapsed ms
        form
          .querySelectorAll<HTMLInputElement>('input[name="phone"], input[type="tel"]')
          .forEach((tel) => {
            const cleanTel = normalizeIndianMobile(tel.value);
            if (cleanTel && tel.name) {
              formData.set(tel.name, cleanTel);
            }
          });
        if (typeof performance !== "undefined" && formMountPerf > 0) {
          formData.set(
            "ks_elapsed_ms",
            String(Math.max(0, Math.round(performance.now() - formMountPerf)))
          );
        }
        if (turnstileToken) {
          formData.set("cf-turnstile-response", turnstileToken);
        }
        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.textContent = "Submitting Request...";
        }

        try {
          const res = await fetch("/api/submit-inquiry/", {
            method: "POST",
            body: formData,
          });
          const data = (await res.json()) as {
            success?: boolean;
            status?: string;
            inquiry_id?: string;
            message?: string;
          };

          if (statusBox) {
            statusBox.style.display = "block";
            if (res.ok && (data.success || data.status === "success")) {
              pushDataLayerEvent({
                event: "inquiry_submit",
                form_id: form.id || "inquiry",
                inquiry_id: data.inquiry_id || "",
              });
              if (form.id === "appointmentForm") {
                statusBox.className = "bk-alert-box success";
                statusBox.innerHTML = `<div class="bk-alert-title"><i class="fa-solid fa-circle-check"></i> Appointment Request Received!</div><p class="bk-alert-desc">${
                  data.message ||
                  `Thank you! Your appointment request has been logged (Ref #${
                    data.inquiry_id || "KH-REQ"
                  }). Our hospital coordinator will call you shortly.`
                }</p>`;
              } else {
                statusBox.className = "form-status-msg is-success";
                statusBox.textContent =
                  data.message ||
                  "Thank you! Your inquiry has been received. Our team will contact you shortly.";
              }
              form.reset();
              inputs.forEach((i) => i.removeAttribute("aria-invalid"));
            } else {
              statusBox.className =
                form.id === "appointmentForm"
                  ? "bk-alert-box error"
                  : "form-status-msg is-error";
              statusBox.textContent =
                data.message ||
                "Unable to submit request. Please call +91-98780-27290 directly.";
            }
            statusBox.scrollIntoView({ behavior: "smooth", block: "nearest" });
          }
        } catch {
          if (statusBox) {
            statusBox.style.display = "block";
            statusBox.className =
              form.id === "appointmentForm"
                ? "bk-alert-box error"
                : "form-status-msg is-error";
            statusBox.textContent =
              "Network error. Please call +91-98780-27290 directly.";
          }
        } finally {
          resetFormTurnstile();
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerHTML = originalBtnHtml;
          }
        }
      };

      form.addEventListener("submit", onSubmit);
      cleanups.push(() => form.removeEventListener("submit", onSubmit));
    });

    // 11. Client-side fragment/hash guard for malformed hashes (e.g. /##, /#, /#@!)
    const validateHash = () => {
      const p = window.location.pathname;
      if (p === "/404/" || p === "/404") return;
      const href = window.location.href;
      const hash = window.location.hash;
      if (href.includes("#")) {
        const isTextFragment = hash.startsWith("#:~:text=");
        const isSafeAnchor = /^#[a-zA-Z0-9_-]+$/.test(hash);
        if (!hash || hash.indexOf("#", 1) !== -1 || (!isTextFragment && !isSafeAnchor)) {
          window.location.replace("/404/");
        }
      }
    };
    validateHash();
    window.addEventListener("hashchange", validateHash);
    cleanups.push(() => window.removeEventListener("hashchange", validateHash));

    return () => {
      isDisposed = true;
      cleanups.forEach((fn) => fn());
    };
  }, [pathname, router, turnstileEnabled, turnstileSiteKey]);

  return null;
}
