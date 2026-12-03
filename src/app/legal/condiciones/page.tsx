import type { Metadata } from "next";
import { LegalPage } from "@/components/app/legal-page";

export const metadata: Metadata = { title: "Condiciones de uso" };

export default function TermsPage() {
  return (
    <LegalPage title="Condiciones de uso">
      <h2>1. El servicio</h2>
      <p>
        AUTOMATIWORK es una aplicación para que las empresas gestionen las fichas y documentos de su personal. La presta [RAZÓN SOCIAL], con
        NIF [NIF].
      </p>
      <h2>2. Cuentas</h2>
      <ul>
        <li>Cada cuenta es personal. No compartas tu contraseña.</li>
        <li>Quien da de alta una empresa declara estar autorizado para hacerlo y para tratar los datos de su personal.</li>
        <li>Podemos suspender una cuenta o una empresa si se usa de forma ilícita o contraria a estas condiciones.</li>
      </ul>
      <h2>3. Datos que subes</h2>
      <p>
        Eres responsable de que los datos y documentos que subes sean correctos y de tener base legal para tratarlos. Solo las personas
        autorizadas de tu empresa pueden verlos.
      </p>
      <h2>4. Precio y duración</h2>
      <p>[CONDICIONES ECONÓMICAS Y DURACIÓN].</p>
      <h2>5. Responsabilidad</h2>
      <p>[LIMITACIÓN DE RESPONSABILIDAD REVISADA POR UN PROFESIONAL].</p>
      <h2>6. Ley aplicable</h2>
      <p>Estas condiciones se rigen por la ley española. [FUERO].</p>
    </LegalPage>
  );
}
