import { useState } from "react";
import "./UpdateBanner.css";

export default function UpdateBanner({
  version,
  onInstall,
  onDismiss,
}: {
  version: string;
  onInstall: () => Promise<void>;
  onDismiss: () => void;
}) {
  const [installing, setInstalling] = useState(false);

  async function handleInstall() {
    setInstalling(true);
    try {
      await onInstall();
    } catch (err) {
      console.error("Update install failed", err);
      setInstalling(false);
    }
  }

  return (
    <div className="update-banner">
      <span>FontMaster {version} is ready.</span>
      <button onClick={handleInstall} disabled={installing}>
        {installing ? "Installing…" : "Restart & update"}
      </button>
      <button className="ghost" onClick={onDismiss} disabled={installing}>
        Later
      </button>
    </div>
  );
}
