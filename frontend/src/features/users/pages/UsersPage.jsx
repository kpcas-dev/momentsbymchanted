import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Edit3, ShieldAlert } from 'lucide-react'
import { PageHeader } from '../../../components/common/PageHeader'
import { DataTable } from '../../../components/common/DataTable'
import { SearchInput } from '../../../components/common/SearchInput'
import { FormModal } from '../../../components/forms/FormModal'
import { ConfirmModal } from '../../../components/forms/ConfirmModal'
import { FormInput, FormSelect } from '../../../components/forms/FormFields'
import { ErrorState } from '../../../components/feedback/States'
import { useAuth } from '../../auth/hooks/useAuth'
import { userService } from '../services/userService'

const OWNER_EMAIL = 'ken.panlilio.cas@gmail.com'
const ROLES = ['admin', 'manager', 'cashier']
const emptyForm = { full_name: '', email: '', password: '', role: 'cashier', contact_number: '', is_active: true }

export function UsersPage() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [editor, setEditor] = useState(null)
  const [managementOpen, setManagementOpen] = useState(false)
  const [confirmClearOpen, setConfirmClearOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const isOwner = user?.email?.toLowerCase() === OWNER_EMAIL
  const users = useQuery({ queryKey: ['users'], queryFn: userService.list })
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['users'] })
  const create = useMutation({ mutationFn: userService.create, onSuccess: () => { refresh(); closeEditor() } })
  const update = useMutation({ mutationFn: userService.update, onSuccess: () => { refresh(); closeEditor() } })
  const clearOrders = useMutation({
    mutationFn: userService.clearOrders,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['orders'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      setConfirmClearOpen(false)
      setManagementOpen(false)
    },
  })
  const closeEditor = () => {
    setEditor(null)
    setForm(emptyForm)
  }
  const openEditor = (record = null) => {
    setEditor(record ?? {})
    setForm(record ? { ...emptyForm, ...record, password: '' } : emptyForm)
  }
  const submit = (event) => {
    event.preventDefault()
    if (editor?.id) {
      const { full_name, role, contact_number, is_active } = form
      update.mutate({ id: editor.id, values: { full_name, role, contact_number: contact_number || null, is_active } })
      return
    }
    create.mutate({ ...form, contact_number: form.contact_number || null })
  }
  const rows = useMemo(() => (users.data?.data ?? []).filter((record) =>
    `${record.full_name} ${record.email} ${record.role}`.toLowerCase().includes(search.toLowerCase()),
  ), [users.data, search])
  const columns = [
    { key: 'full_name', label: 'Full name' },
    { key: 'email', label: 'Email' },
    { key: 'role', label: 'Role', render: (row) => <span className="capitalize text-cream">{row.role}</span> },
    { key: 'is_active', label: 'Status', render: (row) => <span className={row.is_active ? 'text-emerald-300' : 'text-stone-500'}>{row.is_active ? 'Active' : 'Inactive'}</span> },
    { key: 'actions', label: '', render: (row) => <button className="rounded-lg p-2 text-stone-400 hover:bg-stone-800 hover:text-cream" title="Edit user" onClick={() => openEditor(row)}><Edit3 size={16} /></button> },
  ]
  const error = create.error || update.error
  return <>
    <PageHeader
      title="Users"
      description="Staff access, roles, and account status."
      action="Add user"
      onAction={() => openEditor()}
      secondaryAction={isOwner ? 'Management' : undefined}
      onSecondaryAction={() => setManagementOpen(true)}
    />
    <SearchInput value={search} onChange={setSearch} />
    <div className="mt-5">
      {users.error ? <ErrorState message={users.error.message} /> : <DataTable columns={columns} rows={rows} isLoading={users.isLoading} />}
    </div>
    <FormModal open={Boolean(editor)} onClose={closeEditor} title={editor?.id ? 'Edit user' : 'Add user'}>
      <form className="space-y-4" onSubmit={submit}>
        <FormInput label="Full name" value={form.full_name} onChange={(event) => setForm({ ...form, full_name: event.target.value })} required />
        {!editor?.id && <>
          <FormInput label="Email" type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} required />
          <FormInput label="Temporary password" type="password" minLength="8" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} required />
        </>}
        <FormSelect label="Role" value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value })}>
          {ROLES.map((role) => <option key={role} value={role}>{role[0].toUpperCase() + role.slice(1)}</option>)}
        </FormSelect>
        <FormInput label="Contact number" value={form.contact_number ?? ''} onChange={(event) => setForm({ ...form, contact_number: event.target.value })} />
        {editor?.id && <label className="flex items-center gap-2 text-sm text-stone-300"><input type="checkbox" checked={form.is_active} onChange={(event) => setForm({ ...form, is_active: event.target.checked })} /> Active account</label>}
        {error && <p className="text-sm text-red-300">{error.message}</p>}
        <div className="flex justify-end gap-3 pt-2"><button type="button" className="btn-secondary" onClick={closeEditor}>Cancel</button><button className="btn-primary" disabled={create.isPending || update.isPending}>{create.isPending || update.isPending ? 'Saving…' : 'Save user'}</button></div>
      </form>
    </FormModal>
    <FormModal open={managementOpen} onClose={() => setManagementOpen(false)} title="Management">
      <div className="space-y-5"><div className="flex gap-3 rounded-xl border border-red-900/60 bg-red-950/30 p-4 text-sm text-stone-300"><ShieldAlert className="mt-0.5 shrink-0 text-red-300" size={20} /><p>Clear every order, payment, order item, and promo usage. This permanently removes sales history and cannot be undone.</p></div><div className="flex justify-end gap-3"><button className="btn-secondary" onClick={() => setManagementOpen(false)}>Cancel</button><button className="btn-primary bg-red-800 hover:bg-red-700" onClick={() => setConfirmClearOpen(true)}>Clear all orders</button></div></div>
    </FormModal>
    <ConfirmModal open={confirmClearOpen} onClose={() => setConfirmClearOpen(false)} onConfirm={() => clearOrders.mutate()} title="Permanently clear all orders?" message="This will delete every order and its related payments, items, and promo usages. This cannot be undone." danger />
    {clearOrders.error && <p className="mt-4 text-sm text-red-300">{clearOrders.error.message}</p>}
  </>
}
