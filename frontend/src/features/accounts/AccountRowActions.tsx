// Owner: M2 (Req: ACC-15, ACC-16, ACC-07a, GEN-03)
'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Copy, Eye, EyeOff, RefreshCw } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { TextArea } from '@/components/ui/TextArea';
import { useConfirm } from '@/components/ui/confirm';
import { useToast } from '@/components/ui/toast';
import {
  allowedActions,
  generateTemporaryPassword,
  PASSWORD_REGEX,
  roleLabel,
  type AdminAccount,
} from './admin-accounts';

const PASSWORD_RULE =
  'At least 8 characters with at least one letter and one digit';

function errorText(err: unknown, fallback: string): string {
  return err instanceof ApiError && err.status < 500 && err.message
    ? err.message
    : fallback;
}

export function AccountRowActions({ account }: { account: AdminAccount }) {
  const router = useRouter();
  const confirm = useConfirm();
  const toast = useToast();
  const [dialog, setDialog] = useState<'suspend' | 'reset' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const actions = allowedActions(account);

  if (!actions.suspend && !actions.reactivate && !actions.resetPassword) {
    return <span className="text-xs text-muted">—</span>;
  }

  // ACC-15/16: reactivate after a confirmation
  const reactivate = async () => {
    setError(null);
    const ok = await confirm({
      title: 'Reactivate this account?',
      message: `${account.fullName} (${account.email}) will be able to sign in again and will be notified.`,
      confirmLabel: 'Reactivate',
    });
    if (!ok) return;
    setBusy(true);
    try {
      await apiFetch(`/api/admin/accounts/${account.id}/reactivate`, {
        method: 'PATCH',
      });
      toast.success(`${account.fullName} was reactivated.`);
      router.refresh();
    } catch (err) {
      setError(errorText(err, 'The account could not be reactivated.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex flex-wrap justify-end gap-2 whitespace-nowrap">
        {actions.suspend && (
          <Button
            size="sm"
            variant="danger"
            onClick={() => {
              setError(null);
              setDialog('suspend');
            }}
          >
            Suspend
          </Button>
        )}
        {actions.reactivate && (
          <Button size="sm" variant="secondary" loading={busy} onClick={reactivate}>
            Reactivate
          </Button>
        )}
        {actions.resetPassword && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setError(null);
              setDialog('reset');
            }}
          >
            Reset password
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="max-w-56 text-right text-xs text-danger">
          {error}
        </p>
      )}

      {dialog === 'suspend' && (
        <SuspendDialog
          account={account}
          onClose={() => setDialog(null)}
          onDone={() => {
            setDialog(null);
            toast.success(`${account.fullName} was suspended.`);
            router.refresh();
          }}
        />
      )}
      {dialog === 'reset' && (
        <ResetPasswordDialog
          account={account}
          onClose={() => {
            setDialog(null);
            router.refresh(); // shows the "must change password" badge
          }}
        />
      )}
    </div>
  );
}

// ACC-15/16: suspend with an optional reason (stored in the audit log)
function SuspendDialog({
  account,
  onClose,
  onDone,
}: {
  account: AdminAccount;
  onClose: () => void;
  onDone: () => void;
}) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/admin/accounts/${account.id}/suspend`, {
        method: 'PATCH',
        json: reason.trim() ? { reason: reason.trim() } : {},
      });
      onDone();
    } catch (err) {
      setError(errorText(err, 'The account could not be suspended.'));
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={onClose} title="Suspend account">
      <form onSubmit={submit} className="space-y-4 text-left">
        <p className="text-sm text-muted">
          <span className="font-medium text-foreground">{account.fullName}</span>{' '}
          ({account.email}, {roleLabel(account.role)}) will be signed out and
          will not be able to sign in until the account is reactivated.
        </p>
        <FormField
          label="Reason"
          htmlFor={`suspend-reason-${account.id}`}
          hint="Optional. Saved in the audit log."
        >
          <TextArea
            id={`suspend-reason-${account.id}`}
            rows={3}
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </FormField>
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" variant="danger" loading={busy}>
            Suspend account
          </Button>
        </div>
      </form>
    </Modal>
  );
}

// ACC-07a: the admin sets a temporary password; the user must change it at next login
function ResetPasswordDialog({
  account,
  onClose,
}: {
  account: AdminAccount;
  onClose: () => void;
}) {
  const [password, setPassword] = useState(() => generateTemporaryPassword());
  const [visible, setVisible] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [copied, setCopied] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!PASSWORD_REGEX.test(password) || password.length > 72) {
      setError(PASSWORD_RULE);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/admin/users/${account.id}/reset-password`, {
        method: 'POST',
        json: { temporaryPassword: password },
      });
      setDone(true);
    } catch (err) {
      setError(errorText(err, 'The password could not be reset.'));
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(password);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  if (done) {
    return (
      <Modal open onClose={onClose} title="Temporary password set">
        <div className="space-y-4 text-left">
          <p className="text-sm text-muted">
            Give this password to{' '}
            <span className="font-medium text-foreground">{account.fullName}</span>{' '}
            privately. They must choose a new password the next time they sign
            in, and their current session has been ended.
          </p>
          <div className="flex items-center gap-2 rounded-lg border border-border bg-surface-muted px-3 py-2">
            <code className="flex-1 font-mono text-base text-foreground">
              {password}
            </code>
            <Button size="sm" variant="secondary" onClick={copy}>
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied ? 'Copied' : 'Copy'}
            </Button>
          </div>
          <p className="text-xs text-muted">
            This password is not shown again and is never stored in the audit log.
          </p>
          <div className="flex justify-end">
            <Button onClick={onClose}>Done</Button>
          </div>
        </div>
      </Modal>
    );
  }

  return (
    <Modal open onClose={onClose} title="Reset password">
      <form onSubmit={submit} noValidate className="space-y-4 text-left">
        <p className="text-sm text-muted">
          Set a temporary password for{' '}
          <span className="font-medium text-foreground">{account.fullName}</span>{' '}
          ({account.email}). They will have to replace it at their next sign-in.
        </p>
        <FormField
          label="Temporary password"
          htmlFor={`temp-password-${account.id}`}
          hint={error ? undefined : PASSWORD_RULE}
          error={error ?? undefined}
          required
        >
          <div className="flex gap-2">
            <Input
              id={`temp-password-${account.id}`}
              type={visible ? 'text' : 'password'}
              autoComplete="off"
              className="font-mono"
              hasError={!!error}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <Button
              variant="secondary"
              aria-label={visible ? 'Hide password' : 'Show password'}
              onClick={() => setVisible((v) => !v)}
            >
              {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </Button>
            <Button
              variant="secondary"
              aria-label="Generate a new password"
              onClick={() => {
                setPassword(generateTemporaryPassword());
                setError(null);
              }}
            >
              <RefreshCw className="h-4 w-4" />
            </Button>
          </div>
        </FormField>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            Set temporary password
          </Button>
        </div>
      </form>
    </Modal>
  );
}
