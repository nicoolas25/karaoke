import "./polyfill";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { Stage } from "./Stage";
import "@fontsource/bebas-neue";
import "./style.css";

createRoot(document.getElementById("root")!).render(
  <>
    <Stage />
    <App />
  </>,
);
