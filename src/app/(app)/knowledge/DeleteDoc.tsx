"use client";

import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { deleteKnowledgeAction } from "@/app/actions";
import { ActionButton } from "@/components/forms";

export function DeleteDoc({ id }: { id: string }) {
  const router = useRouter();
  return (
    <ActionButton className="btn-danger px-2 py-1" confirm="Delete this document?" action={() => deleteKnowledgeAction(id)} onDone={() => router.refresh()}>
      <Trash2 size={14} />
    </ActionButton>
  );
}
