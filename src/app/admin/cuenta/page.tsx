import type { Metadata } from "next";
import { Card, PageHeader } from "@/components/ui/card";
import { requireSuperadmin } from "@/server/auth/session";
import { ChangePasswordForm, ProfileForm } from "@/app/app/cuenta/account-forms";

export const metadata: Metadata = { title: "Mi cuenta" };

export default async function AdminAccountPage() {
  const session = await requireSuperadmin();
  return (
    <>
      <PageHeader title="Mi cuenta" description={session.email} />
      <div className="space-y-6">
        <Card>
          <h2 className="mb-4 text-base font-semibold">Tus datos</h2>
          <ProfileForm name={session.name} />
        </Card>
        <Card>
          <h2 className="mb-4 text-base font-semibold">Contraseña</h2>
          <ChangePasswordForm />
        </Card>
      </div>
    </>
  );
}
