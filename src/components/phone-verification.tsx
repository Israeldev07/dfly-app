import { PhoneCodeVerification } from "@/components/phone-code-verification";
import { PhoneWhatsAppVerification } from "@/components/phone-whatsapp-verification";
import { phoneVerificationMode } from "@/modules/identity/phone-verification";

type Props = {
  /** Celular guardado (E.164) o vacío. */
  phone: string;
  verified: boolean;
  /** Número al que ya se envió un código vigente (solo en el modo con código). */
  pendingPhone?: string | null;
};

/**
 * Verificación del celular según `PHONE_VERIFICATION_MODE`: por defecto el cliente nos escribe por WhatsApp;
 * con `code`, Dfly le envía un código con la plantilla de autenticación.
 */
export function PhoneVerification({ phone, verified, pendingPhone = null }: Props) {
  return phoneVerificationMode() === "code" ? (
    <PhoneCodeVerification phone={phone} verified={verified} pendingPhone={pendingPhone} />
  ) : (
    <PhoneWhatsAppVerification phone={phone} verified={verified} />
  );
}
