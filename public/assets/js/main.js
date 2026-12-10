/**
 * Main JavaScript File
 * Khosla Stone Kidney & Surgical Centre
 *
 * Handles:
 * 1. Sticky Header behavior on scroll
 * 2. Mobile Menu Drawer (Open, Close, Backdrop, Escape key)
 * 3. Mobile Services Accordion (Expand / Collapse)
 * 4. Desktop Dropdown keyboard accessibility
 * 5. Window resize cleanup
 */

(function () {
    'use strict';

    document.addEventListener('DOMContentLoaded', function () {
        initStickyHeader();
        initMobileMenu();
        initMobileAccordion();
        initDesktopDropdown();
        
        // Defer non-critical animations to eliminate forced reflow on initial load
        var deferInit = window.requestIdleCallback || function(cb) { setTimeout(cb, 60); };
        deferInit(function () {
            initClinicalTrajectory();
            initSurgicalSpectrum();
            initHeroParallax();
        });
    });

    /**
     * 1. STICKY HEADER
     * Adds 'is-sticky' class to #mainHeader when scrolling past top bar.
     */
    function initStickyHeader() {
        const header = document.getElementById('mainHeader');
        if (!header) return;

        let lastScrollY = window.scrollY;
        let ticking = false;
        const scrollThreshold = 42; // Height of top bar

        function updateHeader() {
            if (window.scrollY > scrollThreshold) {
                if (!header.classList.contains('is-sticky')) {
                    header.classList.add('is-sticky');
                }
            } else {
                if (header.classList.contains('is-sticky')) {
                    header.classList.remove('is-sticky');
                }
            }
            ticking = false;
        }

        window.addEventListener('scroll', function () {
            lastScrollY = window.scrollY;
            if (!ticking) {
                window.requestAnimationFrame(updateHeader);
                ticking = true;
            }
        }, { passive: true });

        // Run on next animation frame if already scrolled
        if (window.scrollY > scrollThreshold) {
            window.requestAnimationFrame(updateHeader);
        }
    }

    /**
     * 2. MOBILE MENU DRAWER
     * Controls hamburger toggle, backdrop, and side drawer.
     */
    function initMobileMenu() {
        const toggleBtn = document.getElementById('mobileNavToggle');
        const drawer = document.getElementById('mobileDrawer');
        const backdrop = document.getElementById('mobileDrawerBackdrop');
        const closeBtn = document.getElementById('mobileDrawerClose');

        if (!toggleBtn || !drawer || !backdrop) return;

        // Move drawer & backdrop to document.body lazily upon first interaction
        function ensureDrawerInBody() {
            if (document.body && drawer.parentElement !== document.body) {
                document.body.appendChild(backdrop);
                document.body.appendChild(drawer);
            }
        }

        function openDrawer() {
            ensureDrawerInBody();
            drawer.classList.add('is-open');
            backdrop.classList.add('is-visible');
            toggleBtn.classList.add('is-active');
            toggleBtn.setAttribute('aria-expanded', 'true');
            document.body.style.overflow = 'hidden'; // Prevent background scrolling
        }

        function closeDrawer() {
            drawer.classList.remove('is-open');
            backdrop.classList.remove('is-visible');
            toggleBtn.classList.remove('is-active');
            toggleBtn.setAttribute('aria-expanded', 'false');
            document.body.style.overflow = '';
        }

        toggleBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            if (drawer.classList.contains('is-open')) {
                closeDrawer();
            } else {
                openDrawer();
            }
        });

        if (closeBtn) {
            closeBtn.addEventListener('click', closeDrawer);
        }

        backdrop.addEventListener('click', closeDrawer);

        // Close on Escape key
        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape' && drawer.classList.contains('is-open')) {
                closeDrawer();
            }
        });

        // Close mobile drawer if screen is resized to desktop width (> 991px)
        window.addEventListener('resize', function () {
            if (window.innerWidth > 991 && drawer.classList.contains('is-open')) {
                closeDrawer();
            }
        });
    }

    /**
     * 3. MOBILE SERVICES ACCORDION
     * Expand / collapse services submenu in mobile drawer.
     */
    function initMobileAccordion() {
        const accordionToggle = document.getElementById('mobileServicesToggle');
        const accordionContent = document.getElementById('mobileServicesCollapse');

        if (!accordionToggle || !accordionContent) return;

        accordionToggle.addEventListener('click', function () {
            const isExpanded = accordionToggle.getAttribute('aria-expanded') === 'true';
            accordionToggle.setAttribute('aria-expanded', String(!isExpanded));
            accordionContent.classList.toggle('is-open', !isExpanded);
        });
    }

    /**
     * 4. DESKTOP SERVICES DROPDOWN (KEYBOARD ACCESSIBILITY)
     * Supports keyboard navigation (Enter, Space, Escape) on the dropdown toggle.
     */
    function initDesktopDropdown() {
        const dropdownParent = document.getElementById('servicesDropdownParent');
        const dropdownToggle = document.getElementById('servicesDropdownToggle');
        const megaMenu = document.getElementById('servicesMegaMenu');

        if (!dropdownParent || !dropdownToggle || !megaMenu) return;

        let closeTimeout = null;

        function openMenu() {
            clearTimeout(closeTimeout);
            dropdownParent.classList.add('is-open');
            dropdownToggle.setAttribute('aria-expanded', 'true');
        }

        function closeMenuWithDelay() {
            closeTimeout = setTimeout(() => {
                dropdownParent.classList.remove('is-open');
                dropdownToggle.setAttribute('aria-expanded', 'false');
            }, 250);
        }

        dropdownParent.addEventListener('mouseenter', openMenu);
        dropdownParent.addEventListener('mouseleave', closeMenuWithDelay);
        megaMenu.addEventListener('mouseenter', openMenu);
        megaMenu.addEventListener('mouseleave', closeMenuWithDelay);

        dropdownToggle.addEventListener('keydown', function (e) {
            if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
                e.preventDefault();
                const isExpanded = dropdownToggle.getAttribute('aria-expanded') === 'true';
                if (isExpanded) {
                    dropdownParent.classList.remove('is-open');
                    dropdownToggle.setAttribute('aria-expanded', 'false');
                } else {
                    openMenu();
                    const firstLink = megaMenu.querySelector('a');
                    if (firstLink) firstLink.focus();
                }
            }
        });

        // Close dropdown when pressing Escape from within dropdown
        dropdownParent.addEventListener('keydown', function (e) {
            if (e.key === 'Escape') {
                dropdownParent.classList.remove('is-open');
                dropdownToggle.setAttribute('aria-expanded', 'false');
                dropdownToggle.focus();
            }
        });

        // Close dropdown when clicking outside
        document.addEventListener('click', function (e) {
            if (!dropdownParent.contains(e.target)) {
                dropdownParent.classList.remove('is-open');
                dropdownToggle.setAttribute('aria-expanded', 'false');
            }
        });
    }

    /**
     * 5. CLINICAL TRAJECTORY: INTERACTIVE STAGE SHOWCASE (03)
     * Drives the phase pill tabs, visual telemetry slides, and narrative sheet.
     */
    function initClinicalTrajectory() {
        const pills = document.querySelectorAll('.stage-nav-pill');
        const slides = document.querySelectorAll('.trajectory-slide');
        const narratives = document.querySelectorAll('.narrative-content-slot');
        const liveStatus = document.getElementById('trajectoryLiveStatus');
        const stepIndicator = document.getElementById('trajectoryStepIndicator');
        const prevBtn = document.getElementById('trajectoryPrevBtn');
        const nextBtn = document.getElementById('trajectoryNextBtn');
        const section = document.getElementById('precisionStory');

        if (pills.length === 0 || slides.length === 0) return;

        const stageStatuses = {
            1: 'Real-Time Diagnostic Localization',
            2: 'Endourological Access Evaluation',
            3: 'Holmium Laser Lithotripsy Active',
            4: 'Complete Clearance & Restoration'
        };

        let currentPhase = 1;
        const totalPhases = pills.length;
        let autoPlayTimer = null;
        let isPaused = false;

        function goToPhase(phaseNum) {
            currentPhase = phaseNum;

            // Update nav pills
            pills.forEach(pill => {
                const p = parseInt(pill.dataset.phase, 10);
                const isActive = p === phaseNum;
                pill.classList.toggle('is-active', isActive);
                pill.setAttribute('aria-selected', String(isActive));
            });

            // Update visual slides
            slides.forEach(slide => {
                const s = parseInt(slide.dataset.slide, 10);
                slide.classList.toggle('is-active', s === phaseNum);
            });

            // Update narrative content
            narratives.forEach(narrative => {
                const n = parseInt(narrative.dataset.narrative, 10);
                narrative.classList.toggle('is-active', n === phaseNum);
            });

            // Update status & counter
            if (liveStatus && stageStatuses[phaseNum]) {
                liveStatus.textContent = stageStatuses[phaseNum];
            }
            if (stepIndicator) {
                stepIndicator.textContent = `Phase ${phaseNum} of ${totalPhases}`;
            }
        }

        // Pill clicks
        pills.forEach(pill => {
            pill.addEventListener('click', function () {
                const phase = parseInt(pill.dataset.phase, 10);
                if (phase) {
                    goToPhase(phase);
                }
            });
        });

        // Prev / Next controls
        if (prevBtn) {
            prevBtn.addEventListener('click', function () {
                const next = currentPhase === 1 ? totalPhases : currentPhase - 1;
                goToPhase(next);
            });
        }

        if (nextBtn) {
            nextBtn.addEventListener('click', function () {
                const next = currentPhase === totalPhases ? 1 : currentPhase + 1;
                goToPhase(next);
            });
        }

        // Autoplay progression (every 5.5s)
        function startAutoPlay() {
            stopAutoPlay();
            autoPlayTimer = setInterval(function () {
                if (!isPaused) {
                    const next = currentPhase >= totalPhases ? 1 : currentPhase + 1;
                    goToPhase(next);
                }
            }, 5500);
        }

        function stopAutoPlay() {
            if (autoPlayTimer) {
                clearInterval(autoPlayTimer);
                autoPlayTimer = null;
            }
        }

        if (section) {
            section.addEventListener('mouseenter', function () { isPaused = true; });
            section.addEventListener('mouseleave', function () { isPaused = false; });
            section.addEventListener('focusin', function () { isPaused = true; });
            section.addEventListener('focusout', function () { isPaused = false; });
        }

        goToPhase(1);
        startAutoPlay();
    }

    /**
     * 6. SURGICAL SPECTRUM MODALITY FILTERING (07)
     * Filters procedure cards by clinical category.
     */
    function initSurgicalSpectrum() {
        const filterBtns = document.querySelectorAll('.spectrum-filter-btn');
        const cards = document.querySelectorAll('.spectrum-card');

        if (filterBtns.length === 0 || cards.length === 0) return;

        filterBtns.forEach(btn => {
            btn.addEventListener('click', function () {
                filterBtns.forEach(b => b.classList.remove('is-active'));
                btn.classList.add('is-active');

                const filter = btn.dataset.filter;

                cards.forEach(card => {
                    const category = card.dataset.category;
                    if (filter === 'all' || category === filter) {
                        card.style.display = 'flex';
                        setTimeout(function () {
                            card.style.opacity = '1';
                            card.style.transform = 'translateY(0)';
                        }, 20);
                    } else {
                        card.style.opacity = '0';
                        card.style.transform = 'translateY(10px)';
                        setTimeout(function () {
                            card.style.display = 'none';
                        }, 200);
                    }
                });
            });
        });
    }

    /**
     * 8. HERO DEPTH PARALLAX
     */
    function initHeroParallax() {
        const heroCard = document.getElementById('heroVisualCard');
        if (!heroCard) return;

        const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (prefersReducedMotion) return;

        let ticking = false;

        window.addEventListener('scroll', function () {
            if (!ticking && window.scrollY < 800) {
                window.requestAnimationFrame(function () {
                    const scrollY = window.scrollY;
                    heroCard.style.transform = `translateY(${scrollY * 0.08}px) scale(${1 - scrollY * 0.00015})`;
                    ticking = false;
                });
                ticking = true;
            }
        }, { passive: true });
    }
})();
