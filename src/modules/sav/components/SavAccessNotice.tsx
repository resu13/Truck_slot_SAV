export function SavAccessNotice({ allowedRoles }: { allowedRoles: string }) {
  return (
    <section role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-amber-950">
      <h2 className="font-bold">Accès en lecture non autorisé</h2>
      <p className="mt-1 text-sm">
        Cette vue reste disponible dans la navigation, mais ses données et actions sont réservées aux rôles suivants : {allowedRoles}.
      </p>
    </section>
  );
}
