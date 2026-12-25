import { useState } from "react";
import { MenuIcon, SyncIcon, VideoIcon } from "./icons";
import { Panel } from "./Panel";
import type { Sync } from "./songs";

type Props = {
  sync?: Sync;
  onSync: () => void;
  onVideo: () => void;
};

/** Ce qui se règle pour une chanson : calage, paroles et vidéo. */
export function SongMenu({ sync, onSync, onVideo }: Props) {
  const [open, setOpen] = useState(false);
  if (!open)
    return (
      <button className="quiet" aria-expanded={false} onClick={() => setOpen(true)}>
        <MenuIcon /> Chanson
      </button>
    );
  const leave = (go: () => void) => () => {
    setOpen(false);
    go();
  };
  return (
    <Panel onClose={() => setOpen(false)}>
      <button onClick={leave(onSync)}>
        <SyncIcon /> {sync === "sûr" ? "Recaler" : "Caler"} ou changer les paroles
      </button>
      <button onClick={leave(onVideo)}>
        <VideoIcon /> Changer de vidéo
      </button>
    </Panel>
  );
}
