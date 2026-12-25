import "./polyfill";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { watchPhone } from "./phone";
import { Stage } from "./Stage";
import "@fontsource/bebas-neue";
import "./style.css";

watchPhone();
createRoot(document.getElementById("root")!).render(
  <>
    <Stage />
    <App />
  </>,
);
