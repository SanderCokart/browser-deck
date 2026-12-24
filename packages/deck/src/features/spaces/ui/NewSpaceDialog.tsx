import { useState } from "preact/hooks";
import { debugError } from "@browser-deck/core/debug";
import { sendExtensionMessage } from "../../../shared/messaging/client";
import { TextPromptDialog } from "../../search/ui/components/TextPromptDialog";

/** Names a new Deck space and creates it; the window switches to it. */
export function NewSpaceDialog({ count, onClose }: { count: number; onClose: () => void }) {
  const [name, setName] = useState(`Space ${count + 1}`);
  return (
    <TextPromptDialog
      title="New space"
      fieldLabel="Name"
      value={name}
      error={null}
      onChange={setName}
      onCancel={onClose}
      onSubmit={(raw) => {
        const cleaned = raw.trim().replace(/\s+/g, " ");
        onClose();
        if (!cleaned) return;
        void sendExtensionMessage({ type: "createDeckSpace", name: cleaned }).catch(
          (error: unknown) => debugError("Could not create the space:", error),
        );
      }}
    />
  );
}
