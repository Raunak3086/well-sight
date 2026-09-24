'use client';

import React, { useEffect, useState, useCallback } from 'react';
import {
  Users, UserPlus, Shield, ShieldCheck, ShieldAlert,
  KeyRound, Trash2, CheckCircle2, AlertTriangle, RefreshCw
} from 'lucide-react';
import { AuthGuard } from '@/components/layout/AuthGuard';
import { ContentLayout } from '@/components/layout/ContentLayout';
import { PageHeader } from '@/components/layout/PageHeader';
import { StatCard } from '@/components/ui/StatCard';
import { Card, CardHeader, CardBody } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Avatar } from '@/components/ui/Avatar';
import { Alert } from '@/components/ui/Alert';
import { Modal } from '@/components/ui/Modal';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import {
  listUsers, createUser, updateUser, changeUserPassword, deleteUser,
  type UserRecord,
} from '@/lib/api';
import { decodeToken } from '@/lib/auth';

export default function UsersManagementPage() {
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Modals state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createUsername, setCreateUsername] = useState('');
  const [createPassword, setCreatePassword] = useState('');
  const [createRole, setCreateRole] = useState('analyst');
  const [submittingCreate, setSubmittingCreate] = useState(false);

  const [passwordTarget, setPasswordTarget] = useState<UserRecord | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [submittingPassword, setSubmittingPassword] = useState(false);

  // Delete dialog state
  const [deleteTarget, setDeleteTarget] = useState<UserRecord | null>(null);
  const [submittingDelete, setSubmittingDelete] = useState(false);

  const currentUsername = decodeToken()?.sub;

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await listUsers();
      setUsers(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to fetch users');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingCreate(true);
    setError('');
    setSuccess('');
    try {
      await createUser({
        username: createUsername.trim(),
        password: createPassword,
        role: createRole,
      });
      setSuccess(`User '${createUsername}' created successfully.`);
      setShowCreateModal(false);
      setCreateUsername('');
      setCreatePassword('');
      setCreateRole('analyst');
      fetchUsers();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to create user');
    } finally {
      setSubmittingCreate(false);
    }
  };

  const handleToggleActive = async (user: UserRecord) => {
    try {
      setError('');
      await updateUser(user.id, { is_active: !user.is_active });
      setSuccess(`User '${user.username}' status updated to ${!user.is_active ? 'active' : 'disabled'}.`);
      fetchUsers();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update user status');
    }
  };

  const handleRoleChange = async (user: UserRecord, newRole: string) => {
    try {
      setError('');
      await updateUser(user.id, { role: newRole });
      setSuccess(`User '${user.username}' role changed to ${newRole}.`);
      fetchUsers();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update role');
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordTarget) return;
    setSubmittingPassword(true);
    setError('');
    try {
      await changeUserPassword(passwordTarget.id, { new_password: newPassword });
      setSuccess(`Password for '${passwordTarget.username}' updated successfully.`);
      setPasswordTarget(null);
      setNewPassword('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update password');
    } finally {
      setSubmittingPassword(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setSubmittingDelete(true);
    try {
      setError('');
      await deleteUser(deleteTarget.id);
      setSuccess(`User '${deleteTarget.username}' has been deleted.`);
      setDeleteTarget(null);
      fetchUsers();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to delete user');
    } finally {
      setSubmittingDelete(false);
    }
  };

  const totalUsers = users.length;
  const activeUsers = users.filter((u) => u.is_active).length;
  const adminCount = users.filter((u) => u.role === 'admin').length;

  return (
    <AuthGuard requiredRole="admin">
      <ContentLayout>
        <PageHeader
          title="User & Access Management"
          description="Manage operator accounts, RBAC role permissions, and authentication credentials"
          breadcrumbs={[
            { label: 'Overview', href: '/dashboard' },
            { label: 'User & Access' }
          ]}
          action={
            <Button onClick={() => setShowCreateModal(true)} className="font-semibold shadow-sm">
              <UserPlus className="w-4 h-4 mr-2" />
              <span>Create User</span>
            </Button>
          }
        />

        <div className="space-y-6">
          {/* Notifications */}
          {error && (
            <Alert variant="danger" title="Account Error" onDismiss={() => setError('')}>
              {error}
            </Alert>
          )}
          {success && (
            <Alert variant="success" title="Success" onDismiss={() => setSuccess('')}>
              {success}
            </Alert>
          )}

          {/* Stats Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <StatCard
              title="Total Accounts"
              value={totalUsers}
              subtitle="Registered operators"
              icon={<Users className="w-5 h-5 text-primary" />}
            />
            <StatCard
              title="Active Accounts"
              value={activeUsers}
              subtitle="Enabled logins"
              trend={{ direction: 'up', label: 'Active' }}
              icon={<ShieldCheck className="w-5 h-5 text-emerald-500" />}
            />
            <StatCard
              title="Administrators"
              value={adminCount}
              subtitle="Full RBAC privilege"
              icon={<Shield className="w-5 h-5 text-primary" />}
            />
          </div>

          {/* Users Table */}
          <Card>
            <CardHeader
              title="System Operators & Roles"
              subtitle="Directory of platform users with granular permission scopes"
              action={
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={fetchUsers}
                  disabled={loading}
                  aria-label="Refresh user list"
                  className="h-8 px-2.5 text-muted hover:text-foreground"
                >
                  <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                </Button>
              }
            />

            <CardBody className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-surface-secondary/60 text-muted text-xs font-semibold uppercase tracking-wider border-b border-border">
                      <th className="py-3.5 px-6">ID</th>
                      <th className="py-3.5 px-6">Username</th>
                      <th className="py-3.5 px-6">Assigned Role</th>
                      <th className="py-3.5 px-6">Status</th>
                      <th className="py-3.5 px-6">Created At</th>
                      <th className="py-3.5 px-6 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border text-xs sm:text-sm">
                    {users.map((u) => {
                      const isSelf = u.username === currentUsername;
                      return (
                        <tr key={u.id} className="hover:bg-surface-secondary/40 transition-colors">
                          <td className="py-3.5 px-6 font-mono text-muted text-xs">#{u.id}</td>
                          <td className="py-3.5 px-6 font-bold text-foreground">
                            <div className="flex items-center gap-3">
                              <Avatar
                                src={
                                  u.role === 'admin'
                                    ? '/images/user/owner.png'
                                    : u.role === 'engineer'
                                    ? '/images/user/user-01.jpg'
                                    : '/images/user/user-02.jpg'
                                }
                                name={u.username}
                                size="sm"
                              />
                              <div className="flex items-center gap-2">
                                <span className="capitalize">{u.username}</span>
                                {isSelf && (
                                  <Badge variant="info" className="text-[10px] font-normal">
                                    You
                                  </Badge>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-6">
                            <select
                              aria-label={`Role for ${u.username}`}
                              value={u.role}
                              onChange={(e) => handleRoleChange(u, e.target.value)}
                              disabled={isSelf}
                              className="bg-surface border border-border rounded-lg px-2.5 py-1 text-xs font-medium text-foreground focus:outline-none focus:ring-1 focus:ring-primary disabled:opacity-60"
                            >
                              <option value="admin">admin (Full control)</option>
                              <option value="engineer">engineer (Drilling ops)</option>
                              <option value="analyst">analyst (Read-only)</option>
                            </select>
                          </td>
                          <td className="py-3.5 px-6">
                            <button
                              onClick={() => handleToggleActive(u)}
                              disabled={isSelf}
                              className={`px-2.5 py-1 rounded-full text-xs font-semibold transition-all border ${
                                u.is_active
                                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 hover:bg-emerald-500/20'
                                  : 'bg-danger-500/10 text-danger-500 border-danger-500/20 hover:bg-danger-500/20'
                              } disabled:opacity-50`}
                            >
                              {u.is_active ? 'Active' : 'Disabled'}
                            </button>
                          </td>
                          <td className="py-3.5 px-6 text-muted text-xs font-mono">
                            {u.created_at ? new Date(u.created_at).toLocaleDateString() : '—'}
                          </td>
                          <td className="py-3.5 px-6 text-right space-x-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setPasswordTarget(u);
                                setNewPassword('');
                              }}
                              aria-label={`Reset password for ${u.username}`}
                              className="h-8 px-2 text-muted hover:text-primary"
                              title="Reset Password"
                            >
                              <KeyRound className="w-4 h-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setDeleteTarget(u)}
                              disabled={isSelf}
                              aria-label={`Delete user ${u.username}`}
                              className="h-8 px-2 text-muted hover:text-danger-500 disabled:opacity-30"
                              title={isSelf ? 'Cannot delete your own account' : 'Delete user'}
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                    {users.length === 0 && !loading && (
                      <tr>
                        <td colSpan={6} className="py-12 text-center text-muted text-xs">
                          No operator accounts registered in the database.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </CardBody>
          </Card>

          {/* Create User Modal */}
          <Modal
            isOpen={showCreateModal}
            onClose={() => setShowCreateModal(false)}
            title="Create Operator Account"
            description="Provision a new authenticated user for WellSight intelligence."
            size="md"
          >
            <form onSubmit={handleCreateUser} className="space-y-4 pt-2">
              <div>
                <label className="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">
                  Username
                </label>
                <Input
                  required
                  value={createUsername}
                  onChange={(e) => setCreateUsername(e.target.value)}
                  placeholder="e.g. drilling_engineer_02"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">
                  Initial Password
                </label>
                <Input
                  type="password"
                  required
                  minLength={6}
                  value={createPassword}
                  onChange={(e) => setCreatePassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">
                  Assigned RBAC Role
                </label>
                <select
                  aria-label="Role select"
                  value={createRole}
                  onChange={(e) => setCreateRole(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-surface border border-border rounded-xl text-xs sm:text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary font-medium"
                >
                  <option value="analyst">analyst (Read-only maps, GraphRAG & assessments)</option>
                  <option value="engineer">engineer (Drilling operations, simulator, ingest)</option>
                  <option value="admin">admin (Full system access & user management)</option>
                </select>
              </div>
              <div className="flex gap-3 pt-4 border-t border-border justify-end">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setShowCreateModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={submittingCreate}
                  className="font-semibold"
                >
                  {submittingCreate ? 'Creating Account...' : 'Create Account'}
                </Button>
              </div>
            </form>
          </Modal>

          {/* Reset Password Modal */}
          <Modal
            isOpen={!!passwordTarget}
            onClose={() => setPasswordTarget(null)}
            title={`Reset Password: ${passwordTarget?.username}`}
            description="Assign a new temporary or permanent password for this account."
            size="md"
          >
            <form onSubmit={handleResetPassword} className="space-y-4 pt-2">
              <div>
                <label className="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">
                  New Password
                </label>
                <Input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                />
              </div>
              <div className="flex gap-3 pt-4 border-t border-border justify-end">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setPasswordTarget(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={submittingPassword}
                  className="font-semibold"
                >
                  {submittingPassword ? 'Updating Password...' : 'Set New Password'}
                </Button>
              </div>
            </form>
          </Modal>

          {/* Delete User Confirmation Dialog */}
          <ConfirmDialog
            isOpen={!!deleteTarget}
            onClose={() => setDeleteTarget(null)}
            onConfirm={handleConfirmDelete}
            title="Delete Operator Account"
            message={`Are you sure you want to permanently delete operator '${deleteTarget?.username}'? This action cannot be reversed.`}
            confirmText="Delete Account"
            variant="danger"
            isLoading={submittingDelete}
          />
        </div>
      </ContentLayout>
    </AuthGuard>
  );
}
