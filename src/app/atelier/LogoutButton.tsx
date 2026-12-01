import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { logoutAtelierAction } from "./login/actions";

export function LogoutButton() {
  return (
    <form action={logoutAtelierAction}>
      <Button type="submit" variant="ghost" size="sm" className="text-white hover:bg-white/10 hover:text-white">
        <LogOut className="h-4 w-4" />
        Déconnexion
      </Button>
    </form>
  );
}
