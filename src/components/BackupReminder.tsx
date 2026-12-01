import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { getBackupStatus, shareBackup, snoozeBackup } from '../backup';
import { Icon } from './ui';

/** A card on the recipe list when the last backup is more than a month old (or there is none). */
export function BackupReminder() {
  const status = useLiveQuery(getBackupStatus, []);
  const [busy, setBusy] = useState(false);
  if (!status?.remind) return null;
  return (
    <div className="backup-reminder" role="status">
      <Icon name="shield" size={22} />
      <div>
        <strong>{status.days === undefined ? 'Aucune sauvegarde pour le moment' : `Dernière sauvegarde il y a ${status.days} jours`}</strong>
        <p>Tes recettes ne sont que sur ce téléphone. Envoie une copie sur Google Drive, au cas où.</p>
        <div className="row">
          <button
            className="btn primary small"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await shareBackup();
              } finally {
                setBusy(false);
              }
            }}
          >
            Sauvegarder
          </button>
          <button className="btn ghost small" onClick={snoozeBackup}>
            Plus tard
          </button>
        </div>
      </div>
    </div>
  );
}
