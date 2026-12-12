import React from 'react';
import Modal from '../common/Modal';
import { useDeleteAccount } from '../../hooks/useAccounts';

type Props = {
  accountId: string;
  accountName: string;
  onClose: () => void;
  onDeleted?: () => void;
};

const DeleteConfirmDialog: React.FC<Props> = ({ accountId, accountName, onClose, onDeleted }) => {
  const deleteAccount = useDeleteAccount();

  const handleConfirm = () => {
    deleteAccount.mutate(accountId, {
      onSuccess: () => {
        onDeleted?.();
        onClose();
      }
    });
  };

  return (
    <Modal
      title="Delete Account"
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="button" onClick={handleConfirm} disabled={deleteAccount.isPending}>
            OK
          </button>
        </>
      }
    >
      <p>Delete account: {accountName}?</p>
      {deleteAccount.error && (
        <p className="account-dialog__error" role="alert">
          {(deleteAccount.error as Error).message}
        </p>
      )}
    </Modal>
  );
};

export default DeleteConfirmDialog;
