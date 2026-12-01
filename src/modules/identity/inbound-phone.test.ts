import { describe, expect, it } from "vitest";
import {
  extractInboundToken,
  generateInboundToken,
  hashInboundToken,
  inboundMessageText,
  INBOUND_TOKEN_LENGTH,
  phoneFromWhatsAppId,
  whatsappLink,
} from "./inbound-phone";

describe("token de verificación por WhatsApp", () => {
  it("genera tokens de la longitud y alfabeto esperados", () => {
    for (let i = 0; i < 50; i++) {
      const token = generateInboundToken();
      expect(token).toHaveLength(INBOUND_TOKEN_LENGTH);
      expect(token).toMatch(/^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]+$/);
    }
  });

  it("encuentra el token en el mensaje precargado", () => {
    expect(extractInboundToken(inboundMessageText("AB23CD45"))).toBe("AB23CD45");
  });

  it("tolera minúsculas, espacios y texto alrededor", () => {
    expect(extractInboundToken("hola! dfly-ab23cd45 gracias")).toBe("AB23CD45");
    expect(extractInboundToken("DFLY AB23CD45")).toBe("AB23CD45");
    expect(extractInboundToken("DFLYAB23CD45")).toBe("AB23CD45");
  });

  it("no acepta mensajes sin token ni tokens de otra longitud", () => {
    expect(extractInboundToken("hola, quiero pedir")).toBeNull();
    expect(extractInboundToken("DFLY-AB23CD4")).toBeNull();
    expect(extractInboundToken("DFLY-AB23CD456")).toBeNull();
  });

  it("el hash depende del token y del secreto", () => {
    expect(hashInboundToken("AB23CD45", "s1")).toBe(hashInboundToken("AB23CD45", "s1"));
    expect(hashInboundToken("AB23CD45", "s1")).not.toBe(hashInboundToken("AB23CD46", "s1"));
    expect(hashInboundToken("AB23CD45", "s1")).not.toBe(hashInboundToken("AB23CD45", "s2"));
  });
});

describe("número del remitente", () => {
  it("convierte celulares de Ecuador a E.164", () => {
    expect(phoneFromWhatsAppId("593991234567")).toBe("+593991234567");
  });

  it("rechaza otros países, fijos y formatos raros", () => {
    expect(phoneFromWhatsAppId("15550783881")).toBeNull();
    expect(phoneFromWhatsAppId("59362920000")).toBeNull();
    expect(phoneFromWhatsAppId("+593991234567")).toBeNull();
  });
});

it("arma el enlace wa.me con el texto codificado", () => {
  expect(whatsappLink("+593 98 392 9487", "Código: DFLY-AB")).toBe("https://wa.me/593983929487?text=C%C3%B3digo%3A%20DFLY-AB");
});
