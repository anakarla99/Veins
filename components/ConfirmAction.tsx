import { useState } from "react";

type Props = {
  label: string;
  explanation: string;
  onConfirm: () => Promise<void>;
};

export default function ConfirmAction({ label, explanation, onConfirm }: Props) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    setBusy(true);
    setError("");
    try {
      await onConfirm();
      setConfirm(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="confirm-action">
    {confirm ? <>
      <p>{explanation}</p>
      <div className="button-row">
        <button className="secondary danger" disabled={busy} onClick={submit}>{busy ? "Saving…" : label}</button>
        <button className="secondary" disabled={busy} onClick={() => { setConfirm(false); setError(""); }}>Go back</button>
      </div>
    </> : <button className="back-button danger" onClick={() => setConfirm(true)}>{label}</button>}
    {error && <p className="error" role="alert">{error}</p>}
  </div>;
}
