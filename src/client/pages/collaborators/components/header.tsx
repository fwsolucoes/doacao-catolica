import { Plus } from "lucide-react";
import { useState } from "react";
import { useCampaignLayout } from "~/client/hooks/useCampaignLayout";
import { Button } from "~/client/components/ui/button";
import { AddCollaboratorModal } from "./addCollaboratorModal";

function CollaboratorsHeader() {
  const [addOpen, setAddOpen] = useState(false);
  const { isCampaignAdmin } = useCampaignLayout();

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight text-(--text-heading)">
            Colaboradores
          </h1>
          <p className="text-sm text-muted-foreground">
            Gerencie quem tem acesso a esta campanha e suas funções.
          </p>
        </div>

        {isCampaignAdmin && (
          <Button className="gap-2" onClick={() => setAddOpen(true)}>
            <Plus size={16} />
            Adicionar colaborador
          </Button>
        )}
      </div>

      {isCampaignAdmin && (
        <AddCollaboratorModal open={addOpen} onClose={() => setAddOpen(false)} />
      )}
    </>
  );
}

export { CollaboratorsHeader };
