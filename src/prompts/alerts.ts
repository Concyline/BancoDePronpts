/** Janela observada para detectar exclusões públicas em massa. */
export const MASS_DELETION_WINDOW_MS = 60 * 60_000;

/** A partir deste número de exclusões públicas na janela, o painel mostra o alerta. */
export const MASS_DELETION_THRESHOLD = 10;

/** Máximo de prompts restaurados de uma vez pela ação em lote. */
export const MASS_RESTORE_LIMIT = 100;

export interface MassDeletionAlert {
  triggered: boolean;
  count: number;
  threshold: number;
  windowMinutes: number;
  since: number;
}

export function massDeletionAlert(count: number, since: number): MassDeletionAlert {
  return {
    triggered: count >= MASS_DELETION_THRESHOLD,
    count,
    threshold: MASS_DELETION_THRESHOLD,
    windowMinutes: MASS_DELETION_WINDOW_MS / 60_000,
    since,
  };
}
