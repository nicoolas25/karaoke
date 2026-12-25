import { useState } from "react";
import { MenuIcon, SyncIcon, VideoIcon } from "./icons";
import { Panel } from "./Panel";
import type { Song, Sync } from "./songs";

type Props = {
  song: Song;
  sync?: Sync;
  /** Pendant le jeu, les paroles ne changent plus. */
  playing: boolean;
  onSync: () => void;
  onVideo: () => void;
  onSave: (song: Song) => void;
};

/** Ce qui se règle pour une chanson : calage, paroles et vidéo. */
export function SongMenu({ song, sync, playing, onSync, onVideo, onSave }: Props) {
  const [open, setOpen] = useState(false);
  if (!open)
    return (
      <button className="quiet" aria-expanded={false} onClick={() => setOpen(true)}>
        <MenuIcon /> Chanson
      </button>
    );
  const choose = (plain: boolean) => onSave({ ...song, plain });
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
      {song.wiki && !playing && (
        <div className="pair" role="group" aria-label="Paroles">
          <button aria-pressed={!song.plain} onClick={() => choose(false)}>
            Paroles de l'émission
          </button>
          <button aria-pressed={!!song.plain} onClick={() => choose(true)}>
            Paroles du disque
          </button>
        </div>
      )}
    </Panel>
  );
}
