import type { ReactNode } from 'react';
import { Modal } from './Modal';

interface ConfirmDialogProps {
  title: string;
  children: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
  busy?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export function ConfirmDialog({
  title,
  children,
  confirmLabel = 'Подтвердить',
  cancelLabel = 'Отмена',
  tone = 'danger',
  busy = false,
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  return (
    <Modal title={title} onClose={busy ? () => undefined : onClose}>
      <div className="stack-sm">{children}</div>
      <div className="modal-actions">
        <button type="button" className="quiet" onClick={onClose} disabled={busy}>
          {cancelLabel}
        </button>
        <button
          type="button"
          className={tone === 'danger' ? 'quiet danger' : 'ts-button-save'}
          onClick={onConfirm}
          disabled={busy}
          data-autofocus
        >
          {busy ? 'Выполняется…' : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
