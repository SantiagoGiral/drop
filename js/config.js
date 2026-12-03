// Cambia estos valores cuando quieras actualizar el WhatsApp o los píxeles de pauta.
// Usa el formato internacional, solo con dígitos y sin el signo +.
window.STORE_CONFIG = {
  whatsappNumber: "573146593348",
  currency: "COP",
  paymentMethods: {
    cod: true,
    transfer: true,
    onlineGateway: null // Listo para "wompi" o "mercadopago" cuando actives pasarela
  },
  tracking: {
    metaPixelId: null,   // Pega aquí tu ID de Meta Pixel cuando lances campañas
    tiktokPixelId: null  // Pega aquí tu ID de TikTok Pixel cuando lances campañas
  }
};
