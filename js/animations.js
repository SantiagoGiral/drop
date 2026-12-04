/**
 * Casa Clara — GSAP + ScrollTrigger Motion Engine
 * Prioritizes transform & opacity, respects prefers-reduced-motion,
 * cleans up contexts on pagehide, and avoids conflicts with dynamic catalog filters.
 */
(() => {
  const gsap = window.gsap;
  const ScrollTrigger = window.ScrollTrigger;
  if (!gsap || !ScrollTrigger) return;

  gsap.registerPlugin(ScrollTrigger);

  const mm = gsap.matchMedia();

  mm.add("(prefers-reduced-motion: no-preference)", () => {
    const ctx = gsap.context(() => {
      // 1. Hero kinetic word reveal & entrance choreography
      const heroWords = document.querySelectorAll(".hero-kinetic-title .kinetic-word");
      const heroItems = document.querySelectorAll("[data-gsap-hero-item]");
      const heroStage = document.querySelector("[data-gsap-hero-stage]");

      if (heroWords.length || heroItems.length || heroStage) {
        const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
        if (heroWords.length) {
          tl.from(heroWords, {
            y: 22,
            opacity: 0,
            duration: 0.62,
            stagger: 0.055,
            clearProps: "transform,opacity"
          });
        }
        if (heroItems.length) {
          tl.from(
            heroItems,
            {
              y: 18,
              opacity: 0,
              duration: 0.56,
              stagger: 0.08,
              clearProps: "transform,opacity"
            },
            heroWords.length ? "-=0.35" : 0
          );
        }
        if (heroStage) {
          tl.from(
            heroStage,
            {
              y: 16,
              scale: 0.985,
              duration: 0.64,
              clearProps: "transform"
            },
            0.06
          );
        }
      }

      // 2. Editorial section headings & product detail card reveals
      gsap.utils.toArray("[data-gsap-reveal]").forEach((el) => {
        gsap.from(el, {
          y: 24,
          opacity: 0,
          duration: 0.68,
          ease: "power3.out",
          clearProps: "transform,opacity",
          scrollTrigger: {
            trigger: el,
            start: "top 88%",
            once: true
          }
        });
      });

      // 3. Staggered card groups (benefits, spaces/categories, steps, FAQ)
      gsap.utils.toArray("[data-gsap-stagger-group]").forEach((group) => {
        const items = group.querySelectorAll("[data-gsap-stagger-item], .space-card");
        if (!items.length) return;
        gsap.from(items, {
          y: 22,
          opacity: 0,
          duration: 0.58,
          stagger: 0.065,
          ease: "power3.out",
          clearProps: "transform,opacity",
          scrollTrigger: {
            trigger: group,
            start: "top 86%",
            once: true
          }
        });
      });

      // 4. Controlled subtle parallax on Editorial Lookbook tiles (desktop only)
      if (window.matchMedia("(min-width: 981px)").matches) {
        gsap.utils.toArray("[data-gsap-parallax]").forEach((tile) => {
          const distance = Number(tile.getAttribute("data-gsap-parallax")) || 14;
          gsap.fromTo(
            tile,
            { y: distance },
            {
              y: -distance,
              ease: "none",
              scrollTrigger: {
                trigger: tile.closest("[data-gsap-parallax-group]") || tile,
                start: "top bottom",
                end: "bottom top",
                scrub: 0.75
              }
            }
          );
        });
      }
    });

    window.addEventListener("pagehide", () => ctx.revert(), { once: true });
    return () => ctx.revert();
  });
})();
