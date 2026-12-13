import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";

// No StrictMode: its double-mount would post two support sessions in dev.
createRoot(document.getElementById("root")!).render(<App />);
