import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { installAuthRedirects } from "./authRedirects";
import "./index.css";

const root = document.getElementById("root");
if (!root) {
  throw new Error("missing #root element");
}

installAuthRedirects();

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
