(() => {
  const number = (window.STORE_CONFIG?.whatsappNumber || "").replace(/\D/g, "");
  const year = document.getElementById("year");

  if (year) {
    year.textContent = new Date().getFullYear();
  }

  const prefersReducedMotion = Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

  // Reading / scroll progress bar along header
  const scrollProgressBar = document.querySelector("[data-scroll-progress]");
  if (scrollProgressBar) {
    let ticking = false;
    const updateScrollProgress = () => {
      const scrollable = document.documentElement.scrollHeight - window.innerHeight;
      const ratio = scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 0;
      scrollProgressBar.style.transform = `scaleX(${ratio})`;
      ticking = false;
    };
    window.addEventListener("scroll", () => {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(updateScrollProgress);
      }
    }, { passive: true });
    updateScrollProgress();
  }

  // Smooth scroll-reveal animations
  if (!prefersReducedMotion && "IntersectionObserver" in window) {
    const revealTargets = [
      ...document.querySelectorAll(".reveal-on-scroll, .catalog-card, .step-card, .faq-item, .related-card")
    ];
    if (revealTargets.length) {
      document.documentElement.classList.add("has-reveal");
      revealTargets.forEach((el, idx) => {
        el.classList.add("reveal-on-scroll");
        if (!el.style.getPropertyValue("--stagger")) {
          el.style.setProperty("--stagger", String(idx % 6));
        }
      });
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
  const sortSelect = document.querySelector("[data-catalog-sort]");
  const emptyState = document.getElementById("catalog-empty");
  const resetButton = document.querySelector("[data-catalog-reset]");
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

    const applyCatalogState = () => {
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
        card.hidden = !show;
        if (show) {
          shown++;
          card.classList.add("is-visible");
        }
      });

      filterButtons.forEach((filter) => {
        const active = filter.dataset.catalogFilter === activeCategory;
        filter.classList.toggle("is-active", active);
        filter.setAttribute("aria-pressed", String(active));
      });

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
        applyCatalogState();
      });
    });

    searchInput?.addEventListener("input", () => {
      searchQuery = searchInput.value;
      visibleLimit = PAGE_SIZE;
      applyCatalogState();
    });

    sortSelect?.addEventListener("change", () => {
      applySort(sortSelect.value);
    });

    loadMoreBtn?.addEventListener("click", () => {
      visibleLimit += PAGE_SIZE;
      applyCatalogState();
    });

    resetButton?.addEventListener("click", () => {
      activeCategory = "all";
      searchQuery = "";
      visibleLimit = PAGE_SIZE;
      if (searchInput) searchInput.value = "";
      if (sortSelect) {
        sortSelect.value = "featured";
        applySort("featured");
      } else {
        applyCatalogState();
      }
    });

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

  // WhatsApp product CTA buttons
  document.querySelectorAll("[data-whatsapp-product]").forEach((button) => {
    const note = document.getElementById(button.dataset.whatsappNote);
    const product = button.dataset.whatsappProduct;
    const price = button.dataset.whatsappPrice;
    const pickerId = button.dataset.whatsappColorPicker;
    const picker = pickerId ? document.querySelector(`[data-color-picker="${pickerId}"]`) : null;
    const variantSelectId = button.dataset.whatsappVariantSelect;
    const variantSelect = variantSelectId ? document.querySelector(`[data-whatsapp-variant-select="${variantSelectId}"]`) : null;

    if (number) {
      if (variantSelect) {
        button.setAttribute("aria-disabled", "true");
        button.textContent = "Selecciona una opción";
        variantSelect.addEventListener("change", () => {
          const option = variantSelect.selectedOptions[0];
          if (!option?.value) {
            button.setAttribute("aria-disabled", "true");
            button.textContent = "Selecciona una opción";
            return;
          }
          const selectedPrice = option.dataset.priceText || price;
          const message = `Hola, quiero consultar y hacer un pedido de ${product}. Variante seleccionada: ${option.value}. Precio: ${selectedPrice}.`;
          button.href = `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
          button.target = "_blank";
          button.rel = "noopener noreferrer";
          button.textContent = `Pedir ${option.value} por WhatsApp`;
          button.setAttribute("aria-label", `Consultar y pedir ${product}, variante ${option.value}, por WhatsApp`);
          button.removeAttribute("aria-disabled");
          if (note) note.textContent = "Se abrirá WhatsApp con el mensaje listo para revisar y enviar.";
        });
        button.addEventListener("click", (event) => {
          if (button.getAttribute("aria-disabled") === "true") event.preventDefault();
        });
      } else if (picker) {
        let selectedColor = "";
        button.setAttribute("aria-disabled", "true");

        picker.querySelectorAll("[data-color-value]").forEach((option) => {
          option.addEventListener("click", () => {
            selectedColor = option.dataset.colorValue;
            picker.querySelectorAll("[data-color-value]").forEach((colorOption) => {
              const selected = colorOption === option;
              colorOption.setAttribute("aria-pressed", String(selected));
              colorOption.classList.toggle("is-selected", selected);
            });

            const message = `Hola, quiero consultar y hacer un pedido de ${product}. Color consultado: ${selectedColor}. Precio: ${price}.`;
            button.href = `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
            button.target = "_blank";
            button.rel = "noopener noreferrer";
            button.setAttribute("aria-label", `Consultar ${product}, color ${selectedColor}, por WhatsApp`);
            button.removeAttribute("aria-disabled");
            if (note) {
              note.textContent = `Color seleccionado para consultar: ${selectedColor}. La disponibilidad debe confirmarse con el proveedor.`;
            }
          });
        });

        button.addEventListener("click", (event) => {
          if (!selectedColor) {
            event.preventDefault();
            if (note) {
              note.textContent = "Selecciona un color para preparar tu consulta por WhatsApp.";
            }
          }
        });
      } else {
        const message = `Hola, quiero consultar y hacer un pedido de ${product}. Precio: ${price}.`;
        button.href = `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
        button.target = "_blank";
        button.rel = "noopener noreferrer";
        button.setAttribute("aria-label", `Consultar y pedir ${product} por WhatsApp`);
        button.removeAttribute("aria-disabled");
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
