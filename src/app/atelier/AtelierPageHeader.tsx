import type { AtelierRole } from "@/lib/auth/atelier-role";
import { SavNavbar } from "@/modules/sav/components/SavNavbar";

export function AtelierPageHeader({
  userName,
  userRole,
  title,
}: {
  userName: string;
  userRole: AtelierRole;
  title: string;
}) {
  return (
    <>
      <SavNavbar userName={userName} userRole={userRole} />
      <div className="border-b border-slate-200 bg-white px-4 py-2">
        <p className="mx-auto max-w-[1500px] text-sm font-medium text-slate-600">{title}</p>
      </div>
    </>
  );
}
