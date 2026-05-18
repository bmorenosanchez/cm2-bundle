import React, { useState, useCallback } from "react";
import { CommitmentManager } from "./commitment-manager.jsx";
import { COMMITMENT_DATA } from "../data/commitment-data.js";
import { LOAD_DATA } from "../data/load-data.js";

/**
 * CM2Tab — self-contained mount for the Commitment Manager.
 *
 * Renders the full-screen Commitment Manager modal with fixture data already
 * wired. Pass `onClose` to integrate with your tab navigation (e.g. switch
 * back to a default tab when the user clicks the modal's close button).
 *
 * Optional handlers (`logAction`, `showToast`) let you forward events to your
 * existing observability / toast systems. They default to no-ops.
 */
export default function CM2Tab({
  onClose = () => {},
  logAction = () => {},
  showToast = () => {},
}) {
  const [contracts, setContracts] = useState(COMMITMENT_DATA.contracts);
  const [auditLog, setAuditLog] = useState([]);

  const appendAudit = useCallback((entry) => {
    setAuditLog((prev) => [
      { id: `AUD-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, ...entry },
      ...prev,
    ]);
  }, []);

  return (
    <CommitmentManager
      onClose={onClose}
      logAction={logAction}
      showToast={showToast}
      contracts={contracts}
      setContracts={setContracts}
      auditLog={auditLog}
      appendAudit={appendAudit}
      customers={COMMITMENT_DATA.customers}
      loads={LOAD_DATA.loads}
      initialPassiveSeed={null}
      initialReviewCandidateId={null}
    />
  );
}
