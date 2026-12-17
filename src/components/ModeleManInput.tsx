"use client";

import { Input, type InputProps } from "@/components/ui/input";
import { GAMMES_MAN } from "@/lib/man-authorized-reference";

export function ModeleManInput({ id, ...props }: Omit<InputProps, "id" | "list"> & { id: string }) {
  const listId = `${id}-gammes`;
  return (
    <>
      <Input {...props} id={id} list={listId} />
      <datalist id={listId}>
        {GAMMES_MAN.map((gamme) => <option key={gamme} value={gamme} />)}
      </datalist>
    </>
  );
}
