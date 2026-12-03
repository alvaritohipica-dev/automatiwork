import type { Metadata } from "next";
import { Card, PageHeader } from "@/components/ui/card";
import { requireSession } from "@/server/auth/session";
import { ChangePasswordForm, ProfileForm } from "./account-forms";

export const metadata: Metadata = { title: "Mi cuenta" };

export default async function AccountPage() {
  const session = await requireSession();
  return (
    <>
      <PageHeader title="Mi cuenta" description={session.email} />
      <div className="space-y-6">
        <Card>
          <h2 className="mb-4 text-base font-semibold">Tus datos</h2>
          <ProfileForm name={session.name} />
        </Card>
        <Card>
          <h2 className="mb-1 text-base font-semibold">Contraseña</h2>
          <p className="mb-4 text-sm text-zinc-600">Al cambiarla se cierran tus sesiones en otros dispositivos.</p>
          <ChangePasswordForm />
        </Card>
      </div>
    </>
  );
}
