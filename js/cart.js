(() => {
  const STORAGE_KEY = "casa_clara_cart_v1";
  const formatCop = (val) => "$" + new Intl.NumberFormat("es-CO").format(Math.round(Number(val) || 0));
  const whatsappNumber = (window.STORE_CONFIG?.whatsappNumber || "").replace(/\D/g, "");

  const trackEvent = (eventName, payload = {}) => {
    try {
      if (typeof window.fbq === "function") window.fbq("track", eventName, payload);
      if (window.ttq && typeof window.ttq.track === "function") window.ttq.track(eventName, payload);
    } catch {}
  };

  const COLOMBIA_DEPTS = [
    "Antioquia", "Atlántico", "Bogotá D.C.", "Bolívar", "Boyacá", "Caldas", "Caquetá",
    "Casanare", "Cauca", "Cesar", "Chocó", "Córdoba", "Cundinamarca", "Guainía",
    "Guaviare", "Huila", "La Guajira", "Magdalena", "Meta", "Nariño", "Norte de Santander",
    "Putumayo", "Quindío", "Risaralda", "San Andrés y Providencia", "Santander", "Sucre",
    "Tolima", "Valle del Cauca", "Vaupés", "Vichada"
  ];

  const clampQty = (val) => Math.min(99, Math.max(1, Math.floor(Number(val) || 1)));

  const loadCart = () => {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      return Array.isArray(raw)
        ? raw
            .filter((item) => item && item.id && Number(item.qty) > 0)
            .map((item) => ({ ...item, qty: clampQty(item.qty), price: Math.max(0, Number(item.price) || 0) }))
        : [];
    } catch {
      return [];
    }
  };

  let cart = loadCart();
  let view = "cart"; // "cart" | "checkout" | "done"
  let lastOrderText = "";
  let lastOrderUrl = "";
  let toastTimer = null;

  const saveCart = () => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(cart)); } catch {}
  };

  const resolveImage = (src) => {
    if (!src) return "";
    if (/^(https?:|\/|\.\.\/)/i.test(src)) return src;
    return window.location.pathname.includes("/productos/") ? "../" + src : src;
  };

  const totalItems = () => cart.reduce((sum, item) => sum + item.qty, 0);
  const subtotalCop = () => cart.reduce((sum, item) => sum + item.price * item.qty, 0);

  const escapeHtml = (str) =>
    String(str || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // DOM elements
  const drawer = document.getElementById("cart-drawer");
  const backdrop = document.getElementById("cart-backdrop");
  const bodyEl = document.getElementById("cart-drawer-body");
  const footerEl = document.getElementById("cart-drawer-footer");
  const titleEl = document.getElementById("cart-drawer-title");
  const toastEl = document.getElementById("cart-toast");
  const toastMsg = document.getElementById("cart-toast-msg");

  const updateBadges = (bump = false) => {
    const count = totalItems();
    document.querySelectorAll("[data-cart-count]").forEach((badge) => {
      badge.textContent = String(count);
      badge.classList.toggle("is-empty", count === 0);
      if (bump) {
        badge.classList.remove("is-bump");
        void badge.offsetWidth;
        badge.classList.add("is-bump");
      }
    });
  };

  const showToast = (text) => {
    if (!toastEl || !toastMsg) return;
    toastMsg.textContent = text;
    toastEl.classList.add("is-visible");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("is-visible"), 3400);
  };

  const openDrawer = (initialView = "cart") => {
    if (!drawer || !backdrop) return;
    view = initialView;
    renderDrawer();
    backdrop.hidden = false;
    drawer.hidden = false;
    requestAnimationFrame(() => {
      backdrop.classList.add("is-open");
      drawer.classList.add("is-open");
    });
    document.body.style.overflow = "hidden";
    drawer.focus?.();
  };

  const closeDrawer = () => {
    if (!drawer || !backdrop) return;
    backdrop.classList.remove("is-open");
    drawer.classList.remove("is-open");
    document.body.style.overflow = "";
    setTimeout(() => {
      if (!drawer.classList.contains("is-open")) {
        backdrop.hidden = true;
        drawer.hidden = true;
      }
    }, 280);
  };

  const addItem = ({ id, name, price, priceLabel, image, variant, qty = 1 }) => {
    const safeQty = clampQty(qty);
    const safePrice = Math.max(0, Number(price) || 0);
    const key = variant ? `${id}::${variant}` : id;
    const existing = cart.find((item) => item.key === key);
    if (existing) {
      existing.qty = clampQty(existing.qty + safeQty);
    } else {
      cart.push({
        key,
        id,
        name,
        price: safePrice,
        priceLabel: priceLabel || "Precio",
        image: image || "",
        variant: variant || "",
        qty: safeQty
      });
    }
    saveCart();
    updateBadges(true);
    trackEvent("AddToCart", { content_name: name, content_ids: [id], value: safePrice * safeQty, currency: "COP" });
    if (drawer && !drawer.hidden) renderDrawer();
    showToast(safeQty > 1 ? `Agregados ${safeQty} × ${name}` : `Agregado: ${name}`);
  };

  const changeQty = (key, delta) => {
    const idx = cart.findIndex((i) => i.key === key);
    if (idx === -1) return;
    const nextQty = cart[idx].qty + delta;
    if (nextQty <= 0) cart.splice(idx, 1);
    else cart[idx].qty = clampQty(nextQty);
    saveCart();
    updateBadges(false);
    renderDrawer();
  };

  const removeItem = (key) => {
    cart = cart.filter((i) => i.key !== key);
    saveCart();
    updateBadges(false);
    renderDrawer();
  };

  const clearCart = () => {
    cart = [];
    saveCart();
    updateBadges(false);
    view = "cart";
    renderDrawer();
  };

  const renderCartView = () => {
    if (titleEl) titleEl.textContent = `Tu carrito (${totalItems()})`;
    if (!cart.length) {
      bodyEl.innerHTML = `
        <div class="cart-empty">
          <div class="cart-empty-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>
          </div>
          <h3>Tu carrito está vacío</h3>
          <p>Agrega los organizadores y productos que necesites para armar tu pedido en un solo paso.</p>
          <button type="button" class="button button-dark" data-cart-close>Explorar catálogo</button>
        </div>`;
      footerEl.innerHTML = "";
      footerEl.hidden = true;
      return;
    }

    bodyEl.innerHTML = `
      <ul class="cart-items">
        ${cart.map((item) => `
          <li class="cart-item" data-item-key="${escapeHtml(item.key)}">
            <img class="cart-item-img" src="${escapeHtml(resolveImage(item.image))}" alt="${escapeHtml(item.name)}" width="70" height="70">
            <div class="cart-item-info">
              <div class="cart-item-top">
                <p class="cart-item-name">${escapeHtml(item.name)}</p>
                <button type="button" class="cart-item-remove" data-cart-remove="${escapeHtml(item.key)}" aria-label="Quitar ${escapeHtml(item.name)}">×</button>
              </div>
              ${item.variant ? `<p class="cart-item-variant">Opción: ${escapeHtml(item.variant)}</p>` : ""}
              <div class="cart-item-bottom">
                <div class="cart-qty" aria-label="Cantidad">
                  <button type="button" data-cart-dec="${escapeHtml(item.key)}" aria-label="Reducir cantidad">−</button>
                  <span>${item.qty}</span>
                  <button type="button" data-cart-inc="${escapeHtml(item.key)}" aria-label="Aumentar cantidad">+</button>
                </div>
                <span class="cart-item-price">${item.priceLabel === "Desde" ? "Desde " : ""}${formatCop(item.price * item.qty)}</span>
              </div>
            </div>
          </li>`).join("")}
      </ul>`;

    const hasStartingPrice = cart.some((item) => item.priceLabel === "Desde");
    footerEl.hidden = false;
    footerEl.innerHTML = `
      <div class="cart-summary-row"><span>Productos</span><span>${totalItems()} unidad(es)</span></div>
      <div class="cart-summary-row cart-summary-total">
        <span>Total estimado</span>
        <strong>${hasStartingPrice ? "Desde " : ""}${formatCop(subtotalCop())} COP</strong>
      </div>
      <button type="button" class="button button-dark" data-go-checkout>Continuar al pedido <span aria-hidden="true">→</span></button>
      <button type="button" class="cart-clear-btn" data-cart-clear>Vaciar carrito</button>`;
  };

  const renderCheckoutView = () => {
    if (!cart.length) {
      view = "cart";
      renderCartView();
      return;
    }
    if (titleEl) titleEl.textContent = "Finalizar pedido";
    const hasStartingPrice = cart.some((item) => item.priceLabel === "Desde");
    const deptOptions = COLOMBIA_DEPTS.map((d) => `<option value="${escapeHtml(d)}">${escapeHtml(d)}</option>`).join("");

    bodyEl.innerHTML = `
      <button type="button" class="checkout-back" data-go-cart>← Volver al carrito</button>
      <div class="checkout-mini-summary">
        <span>${totalItems()} producto(s) en tu pedido</span>
        <strong>${hasStartingPrice ? "Desde " : ""}${formatCop(subtotalCop())} COP</strong>
      </div>
      <form class="checkout-form" id="checkout-form" novalidate>
        <div class="checkout-field">
          <label for="co-name">Nombre completo *</label>
          <input id="co-name" name="name" type="text" required autocomplete="name" placeholder="Ej. Laura Gómez">
        </div>
        <div class="checkout-field">
          <label for="co-phone">Celular / WhatsApp *</label>
          <input id="co-phone" name="phone" type="tel" required autocomplete="tel" placeholder="Ej. 310 123 4567">
        </div>
        <div class="checkout-row-2">
          <div class="checkout-field">
            <label for="co-dept">Departamento *</label>
            <select id="co-dept" name="department" required>
              <option value="">Selecciona…</option>
              ${deptOptions}
            </select>
          </div>
          <div class="checkout-field">
            <label for="co-city">Ciudad / Municipio *</label>
            <input id="co-city" name="city" type="text" required autocomplete="address-level2" placeholder="Ej. Medellín">
          </div>
        </div>
        <div class="checkout-field">
          <label for="co-address">Dirección completa y barrio *</label>
          <textarea id="co-address" name="address" required autocomplete="street-address" placeholder="Calle / Carrera, número, apto o casa, barrio y referencia"></textarea>
        </div>
        <fieldset class="payment-methods">
          <legend>Elige cómo quieres pagar</legend>
          <label class="payment-option">
            <input type="radio" name="payment" value="Pago contraentrega (al recibir en casa)" checked>
            <span>
              <span class="payment-option-title">Pago contraentrega <span class="payment-pill">Más usado</span></span>
              <span class="payment-option-desc">Pagas en efectivo cuando recibes tu pedido en casa.</span>
            </span>
          </label>
          <label class="payment-option">
            <input type="radio" name="payment" value="Pago anticipado (Nequi / Daviplata / Transferencia)">
            <span>
              <span class="payment-option-title">Nequi / Daviplata / Transferencia</span>
              <span class="payment-option-desc">Te enviamos los datos por WhatsApp para agilizar tu despacho.</span>
            </span>
          </label>
        </fieldset>
        <p class="checkout-error" id="checkout-error" hidden></p>
      </form>`;

    footerEl.hidden = false;
    footerEl.innerHTML = `
      <button type="button" class="button button-whatsapp" data-confirm-order>Confirmar pedido por WhatsApp <span aria-hidden="true">↗</span></button>
      <p class="checkout-note">Se abrirá WhatsApp con tu resumen completo para que lo revises y envíes. No se realizan cobros automáticos en la web.</p>`;
  };

  const renderDoneView = () => {
    if (titleEl) titleEl.textContent = "Pedido listo para enviar";
    bodyEl.innerHTML = `
      <div class="checkout-done">
        <div class="checkout-done-icon" aria-hidden="true">✓</div>
        <h3>¡Tu resumen quedó listo!</h3>
        <p>Si WhatsApp no se abrió automáticamente, pulsa el botón de abajo o copia el resumen para enviarlo manualmente.</p>
        <div class="checkout-summary-box">${escapeHtml(lastOrderText)}</div>
      </div>`;
    footerEl.hidden = false;
    footerEl.innerHTML = `
      <a class="button button-whatsapp" href="${escapeHtml(lastOrderUrl)}" target="_blank" rel="noopener noreferrer">Abrir WhatsApp de nuevo ↗</a>
      <button type="button" class="button button-outline" data-copy-order>Copiar resumen del pedido</button>
      <button type="button" class="cart-clear-btn" data-finish-clear>Vaciar carrito y seguir explorando</button>`;
  };

  const renderDrawer = () => {
    if (!bodyEl || !footerEl) return;
    if (view === "checkout") renderCheckoutView();
    else if (view === "done") renderDoneView();
    else renderCartView();
  };

  const handleConfirmOrder = () => {
    const form = document.getElementById("checkout-form");
    const errEl = document.getElementById("checkout-error");
    if (!form) return;

    const name = form.elements.name.value.trim();
    const phone = form.elements.phone.value.trim();
    const dept = form.elements.department.value.trim();
    const city = form.elements.city.value.trim();
    const address = form.elements.address.value.trim();
    const payment = form.elements.payment.value || "Pago contraentrega (al recibir en casa)";

    if (!name || !phone || !dept || !city || !address) {
      if (errEl) {
        errEl.textContent = "Por favor completa tu nombre, celular, departamento, ciudad y dirección.";
        errEl.hidden = false;
      }
      return;
    }
    if (phone.replace(/\D/g, "").length < 7) {
      if (errEl) {
        errEl.textContent = "Ingresa un número de celular válido para confirmar tu entrega.";
        errEl.hidden = false;
      }
      return;
    }
    if (errEl) errEl.hidden = true;

    const refCode = "CC-" + String(Date.now()).slice(-4);
    const hasStartingPrice = cart.some((item) => item.priceLabel === "Desde");
    const lines = cart.map((item, i) => {
      const opt = item.variant ? ` (${item.variant})` : "";
      const unit = item.priceLabel === "Desde" ? `Desde ${formatCop(item.price)}` : formatCop(item.price);
      return `${i + 1}. ${item.name}${opt} x${item.qty} — ${unit} COP (Subtotal: ${formatCop(item.price * item.qty)} COP)`;
    });

    lastOrderText = [
      `Hola Casa Clara, quiero confirmar este pedido (${refCode}):`,
      "",
      "*PRODUCTOS:*",
      ...lines,
      "",
      `*TOTAL ESTIMADO:* ${hasStartingPrice ? "Desde " : ""}${formatCop(subtotalCop())} COP`,
      `*MÉTODO DE PAGO:* ${payment}`,
      "",
      "*DATOS DE ENVÍO:*",
      `• Nombre: ${name}`,
      `• Celular: ${phone}`,
      `• Ciudad: ${city}, ${dept}`,
      `• Dirección: ${address}`
    ].join("\n");

    lastOrderUrl = whatsappNumber
      ? `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(lastOrderText)}`
      : "#";

    if (whatsappNumber) {
      window.open(lastOrderUrl, "_blank", "noopener,noreferrer");
    }
    trackEvent("InitiateCheckout", { value: subtotalCop(), currency: "COP", num_items: totalItems() });
    view = "done";
    renderDrawer();
  };

  // Global delegated event listeners
  document.addEventListener("click", (event) => {
    const addBtn = event.target.closest("[data-add-to-cart]");
    if (addBtn) {
      event.preventDefault();
      let selectedVariant = "";

      const selectId = addBtn.dataset.cartVariantSelect;
      if (selectId) {
        const selectEl = document.getElementById(selectId);
        if (selectEl) {
          if (!selectEl.value) {
            selectEl.focus();
            showToast("Selecciona primero una opción para agregar al carrito.");
            return;
          }
          selectedVariant = selectEl.value;
        }
      }

      const pickerId = addBtn.dataset.cartColorPicker;
      if (pickerId) {
        const pickerEl = document.querySelector(`[data-color-picker="${pickerId}"]`);
        const activeColor = pickerEl?.querySelector("[data-color-value].is-selected");
        if (pickerEl && !activeColor) {
          pickerEl.scrollIntoView({ behavior: "smooth", block: "center" });
          showToast("Selecciona primero un color para agregar al carrito.");
          return;
        }
        if (activeColor) selectedVariant = activeColor.dataset.colorValue || "";
      }

      const detailQtyEl = addBtn.closest(".product-detail-actions") ? document.querySelector("[data-detail-qty-input]") : null;
      const requestedQty = detailQtyEl ? clampQty(detailQtyEl.value) : 1;

      addItem({
        id: addBtn.dataset.cartId,
        name: addBtn.dataset.cartName,
        price: Number(addBtn.dataset.cartPrice || 0),
        priceLabel: addBtn.dataset.cartPriceLabel || "Precio",
        image: addBtn.dataset.cartImage || "",
        variant: selectedVariant,
        qty: requestedQty
      });

      const originalHtml = addBtn.dataset.originalHtml || addBtn.innerHTML;
      if (!addBtn.dataset.originalHtml) addBtn.dataset.originalHtml = originalHtml;
      if (!addBtn.classList.contains("offer-cart-mini")) {
        addBtn.classList.add("is-added");
        addBtn.textContent = "✓ Agregado";
        setTimeout(() => {
          addBtn.classList.remove("is-added");
          addBtn.innerHTML = addBtn.dataset.originalHtml;
        }, 1200);
      }
      return;
    }

    if (event.target.closest("[data-cart-open]")) {
      event.preventDefault();
      openDrawer("cart");
      return;
    }
    if (event.target.closest("[data-cart-close]") || event.target === backdrop) {
      closeDrawer();
      return;
    }
    const inc = event.target.closest("[data-cart-inc]");
    if (inc) { changeQty(inc.dataset.cartInc, 1); return; }
    const dec = event.target.closest("[data-cart-dec]");
    if (dec) { changeQty(dec.dataset.cartDec, -1); return; }
    const rem = event.target.closest("[data-cart-remove]");
    if (rem) { removeItem(rem.dataset.cartRemove); return; }
    if (event.target.closest("[data-cart-clear]")) { clearCart(); return; }
    if (event.target.closest("[data-go-checkout]")) { view = "checkout"; renderDrawer(); return; }
    if (event.target.closest("[data-go-cart]")) { view = "cart"; renderDrawer(); return; }
    if (event.target.closest("[data-confirm-order]")) { handleConfirmOrder(); return; }
    if (event.target.closest("[data-finish-clear]")) { clearCart(); closeDrawer(); return; }
    const copyBtn = event.target.closest("[data-copy-order]");
    if (copyBtn && lastOrderText) {
      navigator.clipboard?.writeText(lastOrderText).then(() => {
        copyBtn.textContent = "✓ Resumen copiado";
        setTimeout(() => { copyBtn.textContent = "Copiar resumen del pedido"; }, 1800);
      });
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && drawer && !drawer.hidden) closeDrawer();
  });

  updateBadges(false);
})();
