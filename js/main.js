(() => {
  const number = (window.STORE_CONFIG?.whatsappNumber || "").replace(/\D/g, "");
  const year = document.getElementById("year");

  if (year) {
    year.textContent = new Date().getFullYear();
  }

  const prefersReducedMotion = Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  const supportsFinePointer = Boolean(window.matchMedia?.("(pointer: fine)").matches);

  // Reading / scroll progress bar, sticky header state & back-to-top button
  const scrollProgressBar = document.querySelector("[data-scroll-progress]");
  const backToTopBtn = document.querySelector("[data-back-to-top]");
  {
    let ticking = false;
    const updateScrollUI = () => {
      const y = window.scrollY || 0;
      document.body.classList.toggle("is-scrolled", y > 24);
      if (scrollProgressBar) {
        const scrollable = document.documentElement.scrollHeight - window.innerHeight;
        const ratio = scrollable > 0 ? Math.min(1, Math.max(0, y / scrollable)) : 0;
        scrollProgressBar.style.transform = `scaleX(${ratio})`;
      }
      if (backToTopBtn) {
        const showTop = y > 540;
        if (showTop) {
          backToTopBtn.hidden = false;
          window.requestAnimationFrame(() => backToTopBtn.classList.add("is-visible"));
        } else {
          backToTopBtn.classList.remove("is-visible");
          window.setTimeout(() => {
            if ((window.scrollY || 0) <= 540) backToTopBtn.hidden = true;
          }, 260);
        }
      }
      ticking = false;
    };
    window.addEventListener("scroll", () => {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(updateScrollUI);
      }
    }, { passive: true });
    backToTopBtn?.addEventListener("click", () => {
      window.scrollTo({ top: 0, behavior: prefersReducedMotion ? "auto" : "smooth" });
    });
    updateScrollUI();
  }

  // Desktop Categories Dropdown (accessible click + Escape + outside click)
  const navDropdown = document.querySelector("[data-nav-dropdown]");
  const navDropdownTrigger = navDropdown?.querySelector("[data-nav-dropdown-trigger]");
  const navDropdownPanel = navDropdown?.querySelector(".nav-dropdown-panel");
  const closeNavDropdown = () => {
    if (!navDropdownTrigger || !navDropdownPanel) return;
    navDropdownTrigger.setAttribute("aria-expanded", "false");
    navDropdownPanel.classList.remove("is-open");
    window.setTimeout(() => {
      if (navDropdownTrigger.getAttribute("aria-expanded") === "false") {
        navDropdownPanel.hidden = true;
      }
    }, 200);
  };
  if (navDropdownTrigger && navDropdownPanel) {
    navDropdownTrigger.addEventListener("click", () => {
      const open = navDropdownTrigger.getAttribute("aria-expanded") === "true";
      if (open) {
        closeNavDropdown();
      } else {
        navDropdownPanel.hidden = false;
        navDropdownTrigger.setAttribute("aria-expanded", "true");
        window.requestAnimationFrame(() => navDropdownPanel.classList.add("is-open"));
      }
    });
    navDropdownPanel.querySelectorAll("a").forEach((a) => a.addEventListener("click", closeNavDropdown));
    document.addEventListener("click", (e) => {
      if (!navDropdown.contains(e.target)) closeNavDropdown();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && navDropdownTrigger.getAttribute("aria-expanded") === "true") {
        closeNavDropdown();
        navDropdownTrigger.focus();
      }
    });
  }

  // Accessible Mobile Navigation Drawer
  const mobileMenuOpenBtn = document.querySelector("[data-mobile-menu-open]");
  const mobileDrawer = document.getElementById("mobile-nav-drawer");
  const mobileBackdrop = document.getElementById("mobile-nav-backdrop");
  if (mobileMenuOpenBtn && mobileDrawer && mobileBackdrop) {
    const closeMobileNav = (restoreFocus = false) => {
      mobileDrawer.classList.remove("is-open");
      mobileBackdrop.classList.remove("is-open");
      mobileMenuOpenBtn.setAttribute("aria-expanded", "false");
      document.body.style.overflow = "";
      window.setTimeout(() => {
        if (!mobileDrawer.classList.contains("is-open")) {
          mobileDrawer.hidden = true;
          mobileBackdrop.hidden = true;
        }
      }, 280);
      if (restoreFocus) mobileMenuOpenBtn.focus();
    };
    const openMobileNav = () => {
      mobileDrawer.hidden = false;
      mobileBackdrop.hidden = false;
      mobileMenuOpenBtn.setAttribute("aria-expanded", "true");
      document.body.style.overflow = "hidden";
      window.requestAnimationFrame(() => {
        mobileDrawer.classList.add("is-open");
        mobileBackdrop.classList.add("is-open");
      });
      mobileDrawer.focus?.();
    };
    mobileMenuOpenBtn.addEventListener("click", openMobileNav);
    mobileDrawer.querySelector("[data-mobile-menu-close]")?.addEventListener("click", () => closeMobileNav(true));
    mobileBackdrop.addEventListener("click", () => closeMobileNav(true));
    mobileDrawer.querySelectorAll("[data-mobile-nav-link]").forEach((link) => {
      link.addEventListener("click", () => closeMobileNav(false));
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !mobileDrawer.hidden) closeMobileNav(true);
    });
  }

  // Header search shortcut button -> scroll & focus catalog search
  document.querySelector("[data-header-search-focus]")?.addEventListener("click", () => {
    const input = document.querySelector("[data-catalog-search]");
    if (input) {
      input.scrollIntoView({ behavior: prefersReducedMotion ? "auto" : "smooth", block: "center" });
      window.setTimeout(() => input.focus(), prefersReducedMotion ? 0 : 320);
    }
  });

  // Active section scroll-spy for header navigation links
  const navLinks = [...document.querySelectorAll('.site-nav .nav-link[href^="#"]')];
  if (navLinks.length && "IntersectionObserver" in window) {
    const sections = navLinks
      .map((link) => ({ link, section: document.querySelector(link.getAttribute("href")) }))
      .filter((entry) => entry.section);
    if (sections.length) {
      const spy = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            navLinks.forEach((l) => l.classList.remove("is-active"));
            const match = sections.find((s) => s.section === entry.target);
            match?.link.classList.add("is-active");
          }
        });
      }, { rootMargin: "-32% 0px -56% 0px", threshold: 0.01 });
      sections.forEach(({ section }) => spy.observe(section));
    }
  }

  // 21st.dev-inspired mouse-reactive hero ambient spotlight & subtle 3D stage tilt
  if (!prefersReducedMotion && supportsFinePointer) {
    const heroSection = document.querySelector("[data-hero-spotlight]");
    if (heroSection) {
      let heroFrame = 0;
      let hx = 0;
      let hy = 0;
      heroSection.addEventListener("pointermove", (e) => {
        const rect = heroSection.getBoundingClientRect();
        hx = e.clientX - rect.left;
        hy = e.clientY - rect.top;
        heroSection.classList.add("is-pointer-active");
        if (!heroFrame) {
          heroFrame = window.requestAnimationFrame(() => {
            heroSection.style.setProperty("--hero-mx", `${hx.toFixed(1)}px`);
            heroSection.style.setProperty("--hero-my", `${hy.toFixed(1)}px`);
            heroFrame = 0;
          });
        }
      }, { passive: true });
      heroSection.addEventListener("pointerleave", () => {
        heroSection.classList.remove("is-pointer-active");
      });
    }

    const heroStage = document.querySelector("[data-hero-carousel]");
    if (heroStage) {
      heroStage.addEventListener("pointermove", (e) => {
        const rect = heroStage.getBoundingClientRect();
        const px = (e.clientX - rect.left) / rect.width - 0.5;
        const py = (e.clientY - rect.top) / rect.height - 0.5;
        heroStage.style.setProperty("--tilt-x", `${(-py * 3.6).toFixed(2)}deg`);
        heroStage.style.setProperty("--tilt-y", `${(px * 4.2).toFixed(2)}deg`);
      }, { passive: true });
      heroStage.addEventListener("pointerleave", () => {
        heroStage.style.setProperty("--tilt-x", "0deg");
        heroStage.style.setProperty("--tilt-y", "0deg");
      });
    }

    // 21st.dev-inspired pointer-tracking spotlight glow on cards
    const spotlightSelector = ".catalog-card, .offer-slide-card, .space-card, .step-card, .related-card";
    let activeSpotCard = null;
    let spotFrame = 0;
    let spotX = 0;
    let spotY = 0;
    document.addEventListener("pointermove", (e) => {
      const card = e.target instanceof Element ? e.target.closest(spotlightSelector) : null;
      if (activeSpotCard && activeSpotCard !== card) {
        activeSpotCard.classList.remove("is-spot-active");
        activeSpotCard = null;
      }
      if (!card) return;
      activeSpotCard = card;
      const rect = card.getBoundingClientRect();
      spotX = e.clientX - rect.left;
      spotY = e.clientY - rect.top;
      card.classList.add("is-spot-active");
      if (!spotFrame) {
        spotFrame = window.requestAnimationFrame(() => {
          if (activeSpotCard) {
            activeSpotCard.style.setProperty("--spot-x", `${spotX.toFixed(1)}px`);
            activeSpotCard.style.setProperty("--spot-y", `${spotY.toFixed(1)}px`);
          }
          spotFrame = 0;
        });
      }
    }, { passive: true });
    document.addEventListener("pointerleave", () => {
      if (activeSpotCard) {
        activeSpotCard.classList.remove("is-spot-active");
        activeSpotCard = null;
      }
    });
  }

  // Animated numeric counter for hero catalog count
  if (!prefersReducedMotion) {
    document.querySelectorAll("[data-count-up]").forEach((el) => {
      const target = Number.parseInt(el.dataset.countUp || el.textContent, 10);
      if (!Number.isFinite(target) || target <= 1) return;
      const duration = 900;
      const start = performance.now();
      const stepCount = (now) => {
        const progress = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - progress, 3);
        el.textContent = String(Math.max(1, Math.round(eased * target)));
        if (progress < 1) window.requestAnimationFrame(stepCount);
      };
      window.requestAnimationFrame(stepCount);
    });
  }

  // Smooth animated FAQ accordion (progressive enhancement over semantic <details>)
  document.querySelectorAll("[data-smooth-accordion] details.faq-item").forEach((details) => {
    const summary = details.querySelector("summary");
    const answer = details.querySelector(".faq-answer");
    if (!summary || !answer || prefersReducedMotion || typeof answer.animate !== "function") return;
    let animation = null;
    summary.addEventListener("click", (event) => {
      event.preventDefault();
      if (animation) animation.cancel();
      if (details.open) {
        const startHeight = answer.offsetHeight;
        animation = answer.animate(
          [
            { height: `${startHeight}px`, opacity: 1 },
            { height: "0px", opacity: 0 }
          ],
          { duration: 260, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
        );
        animation.onfinish = () => {
          details.open = false;
          animation = null;
        };
      } else {
        details.open = true;
        const targetHeight = answer.offsetHeight;
        animation = answer.animate(
          [
            { height: "0px", opacity: 0 },
            { height: `${targetHeight}px`, opacity: 1 }
          ],
          { duration: 320, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
        );
        animation.onfinish = () => {
          animation = null;
        };
      }
    });
  });

  // Fallback scroll-reveal animations only when GSAP is unavailable
  if (!prefersReducedMotion && !window.gsap && "IntersectionObserver" in window) {
    const revealTargets = [
      ...document.querySelectorAll(".reveal-on-scroll")
    ];
    if (revealTargets.length) {
      document.documentElement.classList.add("has-reveal");
      const observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      }, { threshold: 0.08, rootMargin: "0px 0px -24px 0px" });
      revealTargets.forEach((el) => observer.observe(el));
    }
  }

  // Featured Offers horizontal slider
  const offersViewport = document.querySelector("[data-offers-slider]");
  if (offersViewport) {
    const slides = [...offersViewport.querySelectorAll("[data-offer-slide]")];
    const prevBtn = document.querySelector("[data-offers-prev]");
    const nextBtn = document.querySelector("[data-offers-next]");
    const dotsWrap = document.querySelector("[data-offers-dots]");
    if (slides.length) {
      let autoTimer = null;
      let paused = prefersReducedMotion;

      const stepWidth = () => {
        const first = slides[0];
        if (!first) return 320;
        const style = window.getComputedStyle(first.parentElement);
        const gap = parseFloat(style.columnGap || style.gap || "20") || 20;
        return first.getBoundingClientRect().width + gap;
      };

      const currentSlideIndex = () => {
        const w = stepWidth();
        return w > 0 ? Math.min(slides.length - 1, Math.max(0, Math.round(offersViewport.scrollLeft / w))) : 0;
      };

      const dots = [];
      if (dotsWrap) {
        dotsWrap.innerHTML = "";
        slides.forEach((_, idx) => {
          const dot = document.createElement("button");
          dot.type = "button";
          dot.className = "offers-dot" + (idx === 0 ? " is-active" : "");
          dot.setAttribute("aria-label", `Ir a oferta destacada ${idx + 1}`);
          dot.addEventListener("click", () => {
            offersViewport.scrollTo({ left: idx * stepWidth(), behavior: "smooth" });
          });
          dotsWrap.appendChild(dot);
          dots.push(dot);
        });
      }

      const syncDots = () => {
        const activeIdx = currentSlideIndex();
        dots.forEach((dot, idx) => dot.classList.toggle("is-active", idx === activeIdx));
      };

      const scrollByCard = (dir) => {
        const maxScroll = offersViewport.scrollWidth - offersViewport.clientWidth;
        if (dir > 0 && offersViewport.scrollLeft >= maxScroll - 8) {
          offersViewport.scrollTo({ left: 0, behavior: "smooth" });
        } else if (dir < 0 && offersViewport.scrollLeft <= 8) {
          offersViewport.scrollTo({ left: maxScroll, behavior: "smooth" });
        } else {
          offersViewport.scrollBy({ left: dir * stepWidth(), behavior: "smooth" });
        }
      };

      const stopAuto = () => { if (autoTimer) clearInterval(autoTimer); autoTimer = null; };
      const startAuto = () => {
        stopAuto();
        if (!paused && !document.hidden) {
          autoTimer = setInterval(() => scrollByCard(1), 4800);
        }
      };

      prevBtn?.addEventListener("click", () => { scrollByCard(-1); startAuto(); });
      nextBtn?.addEventListener("click", () => { scrollByCard(1); startAuto(); });
      offersViewport.addEventListener("scroll", syncDots, { passive: true });
      offersViewport.addEventListener("mouseenter", () => { paused = true; stopAuto(); });
      offersViewport.addEventListener("mouseleave", () => { paused = prefersReducedMotion; startAuto(); });
      offersViewport.addEventListener("touchstart", () => { paused = true; stopAuto(); }, { passive: true });
      offersViewport.addEventListener("focusin", () => { paused = true; stopAuto(); });
      offersViewport.addEventListener("focusout", (e) => {
        if (!offersViewport.contains(e.relatedTarget)) { paused = prefersReducedMotion; startAuto(); }
      });
      offersViewport.addEventListener("keydown", (e) => {
        if (e.key === "ArrowLeft") scrollByCard(-1);
        if (e.key === "ArrowRight") scrollByCard(1);
      });
      document.addEventListener("visibilitychange", startAuto);
      startAuto();
    }
  }

  // General WhatsApp links (header, footer, floating CTA)
  if (number) {
    document.querySelectorAll("[data-whatsapp-general]").forEach((link) => {
      const msg = link.dataset.whatsappGeneral || "Hola, quiero consultar sobre los productos de Casa Clara.";
      link.href = `https://wa.me/${number}?text=${encodeURIComponent(msg)}`;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
    });
  }

  // Catalog filter + search + sort
  const catalogGrid = document.querySelector(".catalog-grid");
  const filterButtons = [...document.querySelectorAll("[data-catalog-filter]")];
  const searchInput = document.querySelector("[data-catalog-search]");
  const searchClearBtn = document.querySelector("[data-catalog-search-clear]");
  const sortSelect = document.querySelector("[data-catalog-sort]");
  const emptyState = document.getElementById("catalog-empty");
  const resetButton = document.querySelector("[data-catalog-reset]");
  const inlineResetButton = document.querySelector("[data-catalog-reset-inline]");
  const loadMoreWrap = document.getElementById("catalog-pagination");
  const loadMoreBtn = document.querySelector("[data-catalog-load-more]");
  const loadMoreNote = document.getElementById("catalog-pagination-note");

  if (catalogGrid && filterButtons.length) {
    const PAGE_SIZE = 24;
    let cards = [...catalogGrid.querySelectorAll(".catalog-card")];
    const filterStatus = document.getElementById("catalog-filter-status");
    const originalOrder = new Map(cards.map((card, idx) => [card, idx]));
    let activeCategory = "all";
    let searchQuery = "";
    let visibleLimit = PAGE_SIZE;

    const normalize = (text) =>
      String(text || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();

    const applyCatalogState = (animateEntrance = false) => {
      const normalizedQuery = normalize(searchQuery);
      let matched = 0;
      let shown = 0;

      cards.forEach((card) => {
        const matchesCategory = activeCategory === "all" || card.dataset.category === activeCategory;
        const haystack = normalize(card.dataset.searchText || card.textContent);
        const matchesSearch = !normalizedQuery || haystack.includes(normalizedQuery);
        const matches = matchesCategory && matchesSearch;
        if (matches) matched++;
        const show = matches && shown < visibleLimit;
        const wasHidden = card.hidden;
        card.hidden = !show;
        if (show) {
          shown++;
          card.classList.add("is-visible");
          if (animateEntrance && !prefersReducedMotion && (wasHidden || shown <= PAGE_SIZE)) {
            card.classList.remove("is-entering");
            card.style.setProperty("--enter-i", String((shown - 1) % 12));
            void card.offsetWidth;
            card.classList.add("is-entering");
          }
        }
      });

      filterButtons.forEach((filter) => {
        const active = filter.dataset.catalogFilter === activeCategory;
        filter.classList.toggle("is-active", active);
        filter.setAttribute("aria-pressed", String(active));
      });

      if (searchClearBtn) searchClearBtn.hidden = !searchQuery.trim();
      if (inlineResetButton) inlineResetButton.hidden = activeCategory === "all" && !normalizedQuery;
      if (emptyState) emptyState.hidden = matched > 0;
      if (loadMoreWrap) {
        const remaining = Math.max(0, matched - shown);
        loadMoreWrap.hidden = remaining === 0;
        if (loadMoreBtn) loadMoreBtn.textContent = `Cargar más productos (+${Math.min(PAGE_SIZE, remaining)})`;
        if (loadMoreNote) loadMoreNote.textContent = `Mostrando ${shown} de ${matched} productos disponibles`;
      }
      if (filterStatus) {
        if (normalizedQuery) {
          filterStatus.textContent = `Mostrando ${shown} de ${matched} resultados para "${searchQuery.trim()}" (catálogo total: ${cards.length}).`;
        } else {
          filterStatus.textContent = `Mostrando ${shown} de ${matched} productos.`;
        }
      }
    };

    const applySort = (mode) => {
      cards = [...cards].sort((a, b) => {
        const priceA = Number(a.dataset.price || 0);
        const priceB = Number(b.dataset.price || 0);
        const nameA = normalize(a.dataset.name || a.querySelector("h3")?.textContent);
        const nameB = normalize(b.dataset.name || b.querySelector("h3")?.textContent);
        if (mode === "price-asc") return priceA - priceB;
        if (mode === "price-desc") return priceB - priceA;
        if (mode === "name-asc") return nameA.localeCompare(nameB, "es");
        return originalOrder.get(a) - originalOrder.get(b);
      });
      cards.forEach((card) => catalogGrid.appendChild(card));
      visibleLimit = PAGE_SIZE;
      applyCatalogState();
    };

    filterButtons.forEach((button) => {
      button.addEventListener("click", () => {
        activeCategory = button.dataset.catalogFilter || "all";
        visibleLimit = PAGE_SIZE;
        applyCatalogState(true);
      });
    });

    searchInput?.addEventListener("input", () => {
      searchQuery = searchInput.value;
      visibleLimit = PAGE_SIZE;
      applyCatalogState(false);
    });

    sortSelect?.addEventListener("change", () => {
      applySort(sortSelect.value);
    });

    loadMoreBtn?.addEventListener("click", () => {
      visibleLimit += PAGE_SIZE;
      applyCatalogState(true);
    });

    const resetCatalogAll = () => {
      activeCategory = "all";
      searchQuery = "";
      visibleLimit = PAGE_SIZE;
      if (searchInput) searchInput.value = "";
      if (sortSelect) {
        sortSelect.value = "featured";
        applySort("featured");
      } else {
        applyCatalogState(true);
      }
    };

    searchClearBtn?.addEventListener("click", () => {
      searchQuery = "";
      if (searchInput) {
        searchInput.value = "";
        searchInput.focus();
      }
      visibleLimit = PAGE_SIZE;
      applyCatalogState(true);
    });

    resetButton?.addEventListener("click", resetCatalogAll);
    inlineResetButton?.addEventListener("click", resetCatalogAll);

    // Footer & space card category quick links
    document.querySelectorAll("[data-footer-category]").forEach((link) => {
      link.addEventListener("click", () => {
        const cat = link.dataset.footerCategory;
        if (cat) {
          activeCategory = cat;
          visibleLimit = PAGE_SIZE;
          applyCatalogState();
        }
      });
    });

    // Reveal all cards if hero link jumps to a hidden card
    document.querySelector("[data-hero-product-link]")?.addEventListener("click", (e) => {
      const target = document.getElementById(e.currentTarget.hash.slice(1));
      if (target?.hidden) {
        activeCategory = "all";
        searchQuery = "";
        if (searchInput) searchInput.value = "";
        visibleLimit = cards.length;
        applyCatalogState();
      }
    });

    // Support URL parameters (?q=... and ?categoria=...) for Google Sitelinks Search Box & shareable links
    const params = new URLSearchParams(window.location.search);
    const initialQuery = params.get("q");
    const initialCat = params.get("categoria");
    if (initialCat && filterButtons.some((b) => b.dataset.catalogFilter === initialCat)) {
      activeCategory = initialCat;
    }
    if (initialQuery && searchInput) {
      searchInput.value = initialQuery;
      searchQuery = initialQuery;
    }
    applyCatalogState();
  }

  // Hero Carousel
  const heroCarousel = document.querySelector("[data-hero-carousel]");
  if (heroCarousel) {
    const slides = [...heroCarousel.querySelectorAll("[data-hero-slide]")];
    const previous = heroCarousel.querySelector("[data-hero-previous]");
    const next = heroCarousel.querySelector("[data-hero-next]");
    const toggle = heroCarousel.querySelector("[data-hero-toggle]");
    const count = heroCarousel.querySelector("[data-hero-count]");
    const caption = heroCarousel.querySelector('.hero-product-caption');
    const category = caption?.querySelector('[data-hero-category]');
    const title = caption?.querySelector('[data-hero-title]');
    const priceLabel = caption?.querySelector('[data-hero-price-label]');
    const price = caption?.querySelector('[data-hero-price]');
    const progressFill = caption?.querySelector("[data-hero-progress]");
    const productLink = heroCarousel.querySelector("[data-hero-product-link]");

    if (slides.length) {
      let current = Math.max(0, slides.findIndex((slide) => !slide.hidden));
      let userPaused = Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
      let pointerPaused = false;
      let focusPaused = false;
      let timer = null;
      let touchStartX = null;

      const restartProgress = () => {
        if (!progressFill || prefersReducedMotion) return;
        progressFill.classList.remove("is-running");
        void progressFill.offsetWidth;
        if (!userPaused) progressFill.classList.add("is-running");
      };

      const render = (index) => {
        current = (index + slides.length) % slides.length;
        const active = slides[current];
        slides.forEach((slide, slideIndex) => {
          const selected = slideIndex === current;
          slide.hidden = !selected;
          slide.setAttribute("aria-hidden", String(!selected));
        });
        if (caption && !prefersReducedMotion) {
          caption.classList.add("is-updating");
          window.setTimeout(() => caption.classList.remove("is-updating"), 180);
        }
        if (count) count.textContent = `${String(current + 1).padStart(2, "0")} / ${String(slides.length).padStart(2, "0")}`;
        if (category) category.textContent = active.dataset.heroCategory || "";
        if (title) title.textContent = active.dataset.heroName || "";
        if (priceLabel) priceLabel.textContent = active.dataset.heroPriceLabel || "";
        if (price) price.textContent = active.dataset.heroPrice || "";
        if (productLink && active.dataset.heroProductId) {
          productLink.href = `#product-${active.dataset.heroProductId}`;
        }
        restartProgress();
      };

      const syncPausedState = () => {
        heroCarousel.classList.toggle("is-paused", userPaused || pointerPaused || focusPaused || document.hidden);
      };
      const stop = () => { if (timer) clearInterval(timer); timer = null; syncPausedState(); };
      const start = () => {
        stop();
        syncPausedState();
        if (!userPaused && !pointerPaused && !focusPaused && slides.length > 1 && !document.hidden) {
          timer = setInterval(() => render(current + 1), 6000);
        }
      };
      const step = (amount) => { render(current + amount); start(); };

      previous?.addEventListener("click", () => step(-1));
      next?.addEventListener("click", () => step(1));
      productLink?.addEventListener("click", () => {
        const target = document.getElementById(productLink.hash.slice(1));
        if (target?.hidden) {
          document.querySelector("[data-catalog-reset]")?.click();
          document.querySelector('[data-catalog-filter="all"]')?.click();
        }
      });
      toggle?.addEventListener("click", () => {
        userPaused = !userPaused;
        toggle.setAttribute("aria-pressed", String(userPaused));
        toggle.setAttribute("aria-label", userPaused ? "Reanudar rotación" : "Pausar rotación");
        toggle.textContent = userPaused ? "▶" : "Ⅱ";
        start();
      });

      heroCarousel.addEventListener("mouseenter", () => { pointerPaused = true; stop(); });
      heroCarousel.addEventListener("mouseleave", () => { pointerPaused = false; start(); });
      heroCarousel.addEventListener("focusin", () => { focusPaused = true; stop(); });
      heroCarousel.addEventListener("focusout", (event) => {
        if (!heroCarousel.contains(event.relatedTarget)) { focusPaused = false; start(); }
      });
      heroCarousel.addEventListener("keydown", (event) => {
        if (event.key === "ArrowLeft") step(-1);
        if (event.key === "ArrowRight") step(1);
      });
      heroCarousel.addEventListener("touchstart", (event) => {
        touchStartX = event.changedTouches[0]?.clientX ?? null;
      }, { passive: true });
      heroCarousel.addEventListener("touchend", (event) => {
        if (touchStartX === null) return;
        const delta = (event.changedTouches[0]?.clientX ?? touchStartX) - touchStartX;
        if (Math.abs(delta) > 40) step(delta < 0 ? 1 : -1);
        touchStartX = null;
      }, { passive: true });

      document.addEventListener("visibilitychange", start);
      render(current);
      if (toggle && userPaused) {
        toggle.setAttribute("aria-pressed", "true");
        toggle.setAttribute("aria-label", "Reanudar rotación");
        toggle.textContent = "▶";
      }
      start();
    }
  }

  // Image fallbacks
  document.querySelectorAll("img[data-image-fallback]").forEach((image) => {
    image.addEventListener("error", () => {
      if (image.dataset.fallbackShown) return;
      image.dataset.fallbackShown = "true";
      image.hidden = true;
      const fallback = document.createElement("span");
      fallback.className = "image-fallback";
      fallback.setAttribute("role", "img");
      fallback.textContent = "Imagen no disponible";
      image.parentElement?.append(fallback);
    });
  });

  // Product detail gallery + click-to-zoom lightbox
  document.querySelectorAll("[data-product-gallery]").forEach((gallery) => {
    const mainImage = gallery.querySelector(".gallery-main-image");
    const thumbnails = [...gallery.querySelectorAll(".gallery-thumbnail")];
    const images = thumbnails
      .map((thumbnail) => thumbnail.querySelector("img")?.getAttribute("src"))
      .filter(Boolean);

    if (mainImage) {
      mainImage.addEventListener("click", () => {
        let backdrop = document.querySelector(".lightbox-backdrop");
        if (!backdrop) {
          backdrop = document.createElement("div");
          backdrop.className = "lightbox-backdrop";
          backdrop.innerHTML = '<button type="button" class="lightbox-close" aria-label="Cerrar vista ampliada">×</button><img class="lightbox-image" src="" alt="">';
          document.body.appendChild(backdrop);
          const close = () => { backdrop.hidden = true; };
          backdrop.querySelector(".lightbox-close").addEventListener("click", close);
          backdrop.addEventListener("click", (e) => { if (e.target === backdrop) close(); });
          document.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
        }
        const zoomImg = backdrop.querySelector(".lightbox-image");
        zoomImg.src = mainImage.currentSrc || mainImage.src;
        zoomImg.alt = mainImage.alt;
        backdrop.hidden = false;
      });
    }

    if (!mainImage || images.length < 2) return;
    const imageDescription = mainImage.alt.replace(/, vista \d+$/, "");
    let current = 0;
    let touchStartX = null;

    const showImage = (index) => {
      current = (index + images.length) % images.length;
      mainImage.classList.add("is-switching");
      window.setTimeout(() => {
        mainImage.src = images[current];
        mainImage.alt = `${imageDescription}, vista ${current + 1}`;
        mainImage.classList.remove("is-switching");
      }, 110);
      thumbnails.forEach((thumbnail, thumbnailIndex) => {
        const active = thumbnailIndex === current;
        thumbnail.classList.toggle("is-active", active);
        thumbnail.setAttribute("aria-pressed", String(active));
      });
    };
    gallery.querySelector(".gallery-previous")?.addEventListener("click", () => showImage(current - 1));
    gallery.querySelector(".gallery-next")?.addEventListener("click", () => showImage(current + 1));
    thumbnails.forEach((thumbnail) => thumbnail.addEventListener("click", () => showImage(Number(thumbnail.dataset.galleryIndex))));
    gallery.addEventListener("keydown", (event) => {
      if (event.key === "ArrowLeft") showImage(current - 1);
      if (event.key === "ArrowRight") showImage(current + 1);
    });
    gallery.addEventListener("touchstart", (event) => {
      touchStartX = event.changedTouches[0]?.clientX ?? null;
    }, { passive: true });
    gallery.addEventListener("touchend", (event) => {
      if (touchStartX === null) return;
      const delta = (event.changedTouches[0]?.clientX ?? touchStartX) - touchStartX;
      if (Math.abs(delta) > 40) showImage(delta < 0 ? current + 1 : current - 1);
      touchStartX = null;
    }, { passive: true });
  });

  // Product detail quantity selector (clamped 1..99)
  const detailQtyInput = document.querySelector("[data-detail-qty-input]");
  const getDetailQty = () => {
    if (!detailQtyInput) return 1;
    const n = Number.parseInt(detailQtyInput.value, 10);
    return Number.isFinite(n) ? Math.min(99, Math.max(1, n)) : 1;
  };
  if (detailQtyInput) {
    const setDetailQty = (val) => {
      const clamped = Math.min(99, Math.max(1, Number.parseInt(val, 10) || 1));
      detailQtyInput.value = String(clamped);
      detailQtyInput.dispatchEvent(new Event("change", { bubbles: true }));
    };
    document.querySelector("[data-detail-qty-dec]")?.addEventListener("click", () => setDetailQty(getDetailQty() - 1));
    document.querySelector("[data-detail-qty-inc]")?.addEventListener("click", () => setDetailQty(getDetailQty() + 1));
    detailQtyInput.addEventListener("change", () => {
      const clamped = getDetailQty();
      if (String(clamped) !== detailQtyInput.value) detailQtyInput.value = String(clamped);
    });
  }

  // WhatsApp product CTA buttons
  document.querySelectorAll("[data-whatsapp-product]").forEach((button) => {
    const note = document.getElementById(button.dataset.whatsappNote);
    const product = button.dataset.whatsappProduct;
    const price = button.dataset.whatsappPrice;
    const pickerId = button.dataset.whatsappColorPicker;
    const picker = pickerId ? document.querySelector(`[data-color-picker="${pickerId}"]`) : null;
    const variantSelectId = button.dataset.whatsappVariantSelect;
    const variantSelect = variantSelectId ? document.querySelector(`[data-whatsapp-variant-select="${variantSelectId}"]`) : null;
    const isDetailBtn = Boolean(button.closest(".product-detail-actions"));

    const qtySuffix = () => {
      if (!isDetailBtn) return "";
      const q = getDetailQty();
      return q > 1 ? ` Cantidad: ${q}.` : "";
    };

    if (number) {
      if (variantSelect) {
        button.setAttribute("aria-disabled", "true");
        button.textContent = "Selecciona una opción";
        const updateVariantLink = () => {
          const option = variantSelect.selectedOptions[0];
          if (!option?.value) {
            button.setAttribute("aria-disabled", "true");
            button.textContent = "Selecciona una opción";
            return;
          }
          const selectedPrice = option.dataset.priceText || price;
          const message = `Hola, estoy interesado en el producto ${product}. Variante seleccionada: ${option.value}.${qtySuffix()} Precio: ${selectedPrice}. ¿Podrían brindarme más información?`;
          button.href = `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
          button.target = "_blank";
          button.rel = "noopener noreferrer";
          button.textContent = `Pedir ${option.value} por WhatsApp`;
          button.setAttribute("aria-label", `Consultar y pedir ${product}, variante ${option.value}, por WhatsApp`);
          button.removeAttribute("aria-disabled");
          if (note) note.textContent = "Se abrirá WhatsApp con el mensaje listo para revisar y enviar.";
        };
        variantSelect.addEventListener("change", updateVariantLink);
        if (isDetailBtn && detailQtyInput) detailQtyInput.addEventListener("change", updateVariantLink);
        button.addEventListener("click", (event) => {
          if (button.getAttribute("aria-disabled") === "true") event.preventDefault();
        });
      } else if (picker) {
        let selectedColor = "";
        button.setAttribute("aria-disabled", "true");

        const updateColorLink = () => {
          if (!selectedColor) return;
          const message = `Hola, estoy interesado en el producto ${product}. Color consultado: ${selectedColor}.${qtySuffix()} Precio: ${price}. ¿Podrían brindarme más información?`;
          button.href = `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
          button.target = "_blank";
          button.rel = "noopener noreferrer";
          button.setAttribute("aria-label", `Consultar ${product}, color ${selectedColor}, por WhatsApp`);
          button.removeAttribute("aria-disabled");
        };

        picker.querySelectorAll("[data-color-value]").forEach((option) => {
          option.addEventListener("click", () => {
            selectedColor = option.dataset.colorValue;
            picker.querySelectorAll("[data-color-value]").forEach((colorOption) => {
              const selected = colorOption === option;
              colorOption.setAttribute("aria-pressed", String(selected));
              colorOption.classList.toggle("is-selected", selected);
            });
            updateColorLink();
            if (note) {
              note.textContent = `Color seleccionado para consultar: ${selectedColor}. La disponibilidad debe confirmarse con el proveedor.`;
            }
          });
        });

        if (isDetailBtn && detailQtyInput) detailQtyInput.addEventListener("change", updateColorLink);

        button.addEventListener("click", (event) => {
          if (!selectedColor) {
            event.preventDefault();
            if (note) {
              note.textContent = "Selecciona un color para preparar tu consulta por WhatsApp.";
            }
          }
        });
      } else {
        const updateBaseLink = () => {
          const message = `Hola, estoy interesado en el producto ${product}.${qtySuffix()} Precio: ${price}. ¿Podrían brindarme más información?`;
          button.href = `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
          button.target = "_blank";
          button.rel = "noopener noreferrer";
          button.setAttribute("aria-label", `Consultar y pedir ${product} por WhatsApp`);
          button.removeAttribute("aria-disabled");
        };
        updateBaseLink();
        if (isDetailBtn && detailQtyInput) detailQtyInput.addEventListener("change", updateBaseLink);
        if (note) {
          note.textContent = "Se abrirá WhatsApp con el mensaje de consulta listo para revisar y enviar.";
        }
      }
    } else {
      button.setAttribute("aria-disabled", "true");
      if (note) {
        note.textContent = "WhatsApp no está configurado. Añade un número en js/config.js para habilitar consultas.";
      }
      button.addEventListener("click", (event) => {
        event.preventDefault();
        if (note) {
          note.textContent = "WhatsApp no está configurado. Añade un número en js/config.js para habilitar consultas.";
        }
      });
    }
  });
})();
