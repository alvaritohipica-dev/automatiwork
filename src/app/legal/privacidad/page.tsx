import type { Metadata } from "next";
import { LegalPage } from "@/components/app/legal-page";

export const metadata: Metadata = { title: "Política de privacidad" };

export default function PrivacyPage() {
  return (
    <LegalPage title="Política de privacidad">
      <h2>1. Quién trata los datos</h2>
      <p>
        Titular del servicio: [RAZÓN SOCIAL], con NIF [NIF] y domicilio en [DIRECCIÓN]. Contacto de privacidad: [CORREO DE CONTACTO].
      </p>
      <h2>2. Datos de las cuentas de usuario</h2>
      <p>
        Para crear y mantener tu cuenta tratamos tu nombre, tu correo electrónico y tu contraseña (guardada cifrada de forma irreversible), así
        como datos técnicos de las sesiones (fecha, dirección IP y navegador) para la seguridad del servicio. La base legal es la ejecución
        del contrato de servicio.
      </p>
      <h2>3. Datos del personal de las empresas clientes</h2>
      <p>
        Los datos de los empleados que cada empresa introduce son responsabilidad de esa empresa. AUTOMATIWORK actúa como encargado del
        tratamiento: solo los guarda y los muestra a las personas autorizadas de esa misma empresa, y no los usa para ningún otro fin.
      </p>
      <h2>4. Dónde se guardan</h2>
      <p>Los datos se alojan en proveedores con servidores en la Unión Europea: [PROVEEDORES Y REGIONES DEFINITIVOS].</p>
      <h2>5. Cuánto tiempo</h2>
      <p>Mientras la cuenta o el contrato estén activos y, después, durante los plazos legales aplicables: [PLAZOS].</p>
      <h2>6. Tus derechos</h2>
      <p>
        Puedes pedir el acceso, la rectificación, la supresión, la oposición, la limitación y la portabilidad de tus datos escribiendo a
        [CORREO DE CONTACTO]. También puedes reclamar ante la Agencia Española de Protección de Datos (aepd.es).
      </p>
      <h2>7. Cookies</h2>
      <p>Solo se usa una cookie técnica imprescindible para mantener la sesión iniciada. No hay cookies de publicidad ni de análisis.</p>
    </LegalPage>
  );
}
