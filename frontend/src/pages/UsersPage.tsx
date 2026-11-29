import { useState, type FormEvent } from 'react';
import { Modal } from '@mantine/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { IconPlus, IconSearch, IconUserCog } from '@tabler/icons-react';
import { apiRequest } from '../api/client';
import type { ApiError, Role, User } from '../api/types';
import { useAuth } from '../auth/useAuth';
import { ErrorState, Feedback, LoadingState, PageHeader } from '../components/AppShell';

type UserList = User[] | { results: User[] };
type UserAction = 'create' | 'password' | 'delete' | null;

export function UsersPage() {
  const { user: currentUser } = useAuth();
  const client = useQueryClient();
  const query = useQuery({ queryKey: ['users'], queryFn: () => apiRequest<UserList>('/api/users/') });
  const users = Array.isArray(query.data) ? query.data : query.data?.results ?? [];
  const [dialog, setDialog] = useState<UserAction>(null);
  const [target, setTarget] = useState<User | null>(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'auditor' | 'technician'>('technician');
  const [search, setSearch] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [fieldError, setFieldError] = useState('');

  const refresh = () => client.invalidateQueries({ queryKey: ['users'] });
  const userAction = useMutation({
    mutationFn: async () => {
      if (dialog === 'create') return apiRequest('/api/users/', { method: 'POST', body: JSON.stringify({ username: username.trim(), password, role }) });
      if (!target) throw new Error('Choose a user first.');
      if (dialog === 'password') return apiRequest(`/api/users/${target.id}/set-password/`, { method: 'POST', body: JSON.stringify({ password }) });
      if (dialog === 'delete') return apiRequest(`/api/users/${target.id}/`, { method: 'DELETE' });
      throw new Error('No action selected.');
    },
    onSuccess: async () => {
      setDialog(null);
      setMessage(dialog === 'create' ? `User ${username.trim()} created.` : dialog === 'password' ? `Password reset for ${target?.username}.` : `Access removed for ${target?.username}.`);
      setError('');
      setPassword('');
      await refresh();
    },
    onError: (reason: ApiError) => setError(reason.message || 'The user action could not be completed.'),
  });
  const updateUser = useMutation({
    mutationFn: ({ id, changes }: { id: number; changes: Partial<User> }) => apiRequest(`/api/users/${id}/`, { method: 'PATCH', body: JSON.stringify(changes) }),
    onSuccess: async () => { setMessage('User updated.'); setError(''); await refresh(); },
    onError: (reason: ApiError) => setError(reason.message || 'The user could not be updated.'),
  });

  function open(action: UserAction, selected?: User) {
    setDialog(action);
    setTarget(selected ?? null);
    setUsername('');
    setPassword('');
    setRole('technician');
    setError('');
    setFieldError('');
    setMessage('');
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFieldError('');
    if (dialog === 'create' && (!username.trim() || username.trim().length > 150)) {
      setFieldError('Enter a username up to 150 characters.');
      return;
    }
    if (dialog !== 'delete' && (password.length < 12 || password.length > 128 || /\s/.test(password))) {
      setFieldError('Password must be 12–128 characters with no whitespace.');
      return;
    }
    userAction.mutate();
  }

  if (query.isLoading) return <LoadingState label="Loading user directory…" />;
  if (query.isError) return <ErrorState message={(query.error as Error).message} retry={() => void query.refetch()} />;
  const filtered = users.filter((item) => `${item.username} ${item.role}`.toLowerCase().includes(search.toLowerCase()));
  return <section><PageHeader eyebrow="ACCESS CONTROL" title="User management" description="Create accounts and manage warehouse access." actions={<button className="button button-primary" data-testid="create-user-button" onClick={() => open('create')}><IconPlus size={18} /> Add user</button>} />
    <Feedback message={message} /><Feedback message={error} kind="error" />
    <article className="content-card users-card"><div className="section-heading"><div><h2>Team members</h2><p>{users.length} accounts</p></div><label className="table-search"><IconSearch size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search users…" aria-label="Search users" /></label></div>
      <div className="table-scroll"><table data-testid="users-table"><thead><tr><th>User</th><th>Role</th><th>Access</th><th>Actions</th></tr></thead><tbody>
        {filtered.map((item) => <tr key={item.id}><td><div className="user-table-name"><span className="user-avatar user-avatar-small">{item.username.slice(0, 1).toUpperCase()}</span><strong>{item.username}{item.id === currentUser?.id && <small className="you-tag">YOU</small>}</strong></div></td>
          <td>{item.role === 'admin' ? <span className="role-badge role-admin">admin</span> : <select aria-label={`Role for ${item.username}`} className="role-select" value={item.role} disabled={updateUser.isPending} onChange={(event) => updateUser.mutate({ id: item.id, changes: { role: event.target.value as Role } })}><option value="auditor">auditor</option><option value="technician">technician</option></select>}</td>
          <td><span className={`access-indicator ${item.is_active ? 'access-active' : 'access-inactive'}`}><i />{item.is_active ? 'Active' : 'Inactive'}</span></td>
          <td><div className="user-actions"><button className="text-button" onClick={() => open('password', item)}>Set password</button>{item.id !== currentUser?.id && item.role !== 'admin' && <><button className="text-button" onClick={() => updateUser.mutate({ id: item.id, changes: { is_active: !item.is_active } })}>{item.is_active ? 'Deactivate' : 'Reactivate'}</button><button className="text-button text-danger" onClick={() => open('delete', item)}>Remove</button></>}</div></td>
        </tr>)}
        {!filtered.length && <tr><td colSpan={4} className="empty-row">No users found.</td></tr>}
      </tbody></table></div>
      <div className="user-admin-note"><IconUserCog size={17} /> Admin access is protected. You cannot remove or deactivate your own account.</div>
    </article>
    <Modal opened={dialog === 'create'} onClose={() => setDialog(null)} title={<span className="modal-title">Create user</span>} centered radius="md" size="sm">
      <form className="form-stack" data-testid="create-user-form" onSubmit={submit}><p className="modal-description">New users can be assigned auditor or technician access.</p><label>Username<input value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="off" /></label><label>Temporary password<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" /><small className="field-hint">12–128 characters, no whitespace.</small></label><label>Role<select value={role} onChange={(event) => setRole(event.target.value as 'auditor' | 'technician')}><option value="technician">Technician</option><option value="auditor">Auditor</option></select></label>{fieldError && <div role="alert" className="inline-error">{fieldError}</div>}{error && <div role="alert" className="inline-error">{error}</div>}<div className="modal-actions"><button className="button button-primary" type="submit" disabled={userAction.isPending}>{userAction.isPending ? 'Creating…' : 'Create user'}</button><button type="button" className="button button-secondary" onClick={() => setDialog(null)}>Cancel</button></div></form>
    </Modal>
    <Modal opened={dialog === 'password'} onClose={() => setDialog(null)} title={<span className="modal-title">Set password</span>} centered radius="md" size="sm">
      <form className="form-stack" onSubmit={submit}><p className="modal-description">Choose a new password for <strong>{target?.username}</strong>.</p><label>New password<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" /></label><small className="field-hint">12–128 characters, no whitespace.</small>{fieldError && <div role="alert" className="inline-error">{fieldError}</div>}{error && <div role="alert" className="inline-error">{error}</div>}<div className="modal-actions"><button className="button button-primary" type="submit" disabled={userAction.isPending}>{userAction.isPending ? 'Saving…' : 'Save password'}</button><button type="button" className="button button-secondary" onClick={() => setDialog(null)}>Cancel</button></div></form>
    </Modal>
    <Modal opened={dialog === 'delete'} onClose={() => setDialog(null)} title={<span className="modal-title">Remove user access?</span>} centered radius="md" size="sm">
      <form className="form-stack" onSubmit={submit}><p className="modal-description">Permanently remove <strong>{target?.username}</strong>? This action cannot be undone.</p>{error && <div role="alert" className="inline-error">{error}</div>}<div className="modal-actions"><button className="button button-danger" type="submit" disabled={userAction.isPending}>{userAction.isPending ? 'Removing…' : 'Remove user'}</button><button type="button" className="button button-secondary" onClick={() => setDialog(null)}>Cancel</button></div></form>
    </Modal>
  </section>;
}
