import { useState } from "react";

const KEY = "demo";

/** Mode démo : les parties jouées ne comptent pas. Il s'arrête avec l'onglet, pour ne pas être oublié. */
export function useDemo() {
  const [demo, setDemo] = useState(sessionStorage.getItem(KEY) !== null);
  const change = (on: boolean) => {
    if (on) sessionStorage.setItem(KEY, "1");
    else sessionStorage.removeItem(KEY);
    setDemo(on);
  };
  return [demo, change] as const;
}
