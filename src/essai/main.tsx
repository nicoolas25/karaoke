import "../polyfill";
import { createRoot } from "react-dom/client";
import "../style.css";
import "./essai.css";
import { Trial } from "./Trial";

createRoot(document.getElementById("root")!).render(<Trial />);
