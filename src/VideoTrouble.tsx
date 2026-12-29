import { RetryIcon } from "./icons";
import type { useYouTube } from "./youtube";

/** Ce qui empêche la vidéo de jouer, et de quoi la relancer. */
export const VideoTrouble = ({ yt }: { yt: ReturnType<typeof useYouTube> }) => (
  <>
    {yt.error && <p className="error">{yt.error}</p>}
    {yt.stuck && (
      <button className="reload" onClick={yt.reload}>
        <RetryIcon /> La vidéo ne démarre pas : recharger
      </button>
    )}
  </>
);
