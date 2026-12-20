import React, { useMemo, useState } from 'react';
import {
  FileText,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { ClientInfo, ClientRecord } from '../types/invoice';

interface ClientsViewProps {
  clients: ClientRecord[];
  onAddOrUpdateClient: (info: ClientInfo, editId?: string) => void;
  onDeleteClient: (client: ClientRecord) => void;
  onUseClient: (client: ClientRecord) => void;
}

const inputBase =
  'w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/5';

export function ClientsView({
  clients,
  onAddOrUpdateClient,
  onDeleteClient,
  onUseClient,
}: ClientsViewProps) {
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [draft, setDraft] = useState<ClientInfo>({
    name: '',
    company: '',
    address: '',
    email: '',
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...clients]
      .sort((a, b) => a.name.localeCompare(b.name))
      .filter((c) => {
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          c.company.toLowerCase().includes(q) ||
          c.email.toLowerCase().includes(q)
        );
      });
  }, [clients, search]);

  const openAdd = () => {
    setEditingId(undefined);
    setDraft({ name: '', company: '', address: '', email: '' });
    setFormOpen(true);
  };

  const openEdit = (client: ClientRecord) => {
    setEditingId(client.id);
    setDraft({
      name: client.name,
      company: client.company,
      address: client.address,
      email: client.email,
    });
    setFormOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.name.trim()) return;
    onAddOrUpdateClient(
      {
        name: draft.name.trim(),
        company: draft.company.trim(),
        address: draft.address.trim(),
        email: draft.email.trim(),
      },
      editingId
    );
    setFormOpen(false);
    setEditingId(undefined);
  };

  return (
    <div className="mx-auto max-w-[1000px] px-4 py-7 sm:px-6 lg:py-9 animate-enter">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Saved Clients
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Reuse client billing details across invoices in one click.
          </p>
        </div>

        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Client
        </button>
      </div>

      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="mt-6 rounded-xl border border-slate-200 bg-white p-5 animate-enter"
        >
          <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-3">
            <h2 className="text-sm font-semibold text-slate-900">
              {editingId ? 'Edit Client' : 'New Client'}
            </h2>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label="Close form"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="cv-name" className="mb-1 block text-xs font-medium text-slate-600">
                Client Name *
              </label>
              <input
                id="cv-name"
                type="text"
                required
                className={inputBase}
                placeholder="Full name"
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              />
            </div>
            <div>
              <label htmlFor="cv-company" className="mb-1 block text-xs font-medium text-slate-600">
                Company
              </label>
              <input
                id="cv-company"
                type="text"
                className={inputBase}
                placeholder="Company name"
                value={draft.company}
                onChange={(e) => setDraft({ ...draft, company: e.target.value })}
              />
            </div>
            <div>
              <label htmlFor="cv-email" className="mb-1 block text-xs font-medium text-slate-600">
                Email
              </label>
              <input
                id="cv-email"
                type="email"
                className={inputBase}
                placeholder="client@company.com"
                value={draft.email}
                onChange={(e) => setDraft({ ...draft, email: e.target.value })}
              />
            </div>
            <div>
              <label htmlFor="cv-address" className="mb-1 block text-xs font-medium text-slate-600">
                Address
              </label>
              <input
                id="cv-address"
                type="text"
                className={inputBase}
                placeholder="City, Country"
                value={draft.address}
                onChange={(e) => setDraft({ ...draft, address: e.target.value })}
              />
            </div>
          </div>

          <div className="mt-4 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
            >
              {editingId ? 'Save Changes' : 'Save Client'}
            </button>
          </div>
        </form>
      )}

      {clients.length > 0 && (
        <div className="relative mt-6 max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/5"
            placeholder="Search clients..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      )}

      {clients.length === 0 ? (
        <div className="mt-6 rounded-xl border border-slate-200 bg-white px-6 py-16 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
            <Users className="h-5 w-5" />
          </div>
          <h2 className="mt-4 text-base font-semibold text-slate-900">
            No saved clients yet
          </h2>
          <p className="mx-auto mt-1.5 max-w-sm text-sm text-slate-500">
            Add a client here or click "Save client to list" while building an invoice.
          </p>
          <button
            type="button"
            onClick={openAdd}
            className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            <Plus className="h-4 w-4" />
            Add First Client
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="mt-6 rounded-xl border border-slate-200 bg-white px-6 py-12 text-center text-sm text-slate-500">
          No clients match "{search}".
        </div>
      ) : (
        <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="divide-y divide-slate-100">
            {filtered.map((client) => (
              <div
                key={client.id}
                className="flex flex-col justify-between gap-3 px-5 py-4 transition-colors hover:bg-slate-50/70 sm:flex-row sm:items-center"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <p className="text-sm font-semibold text-slate-900">
                      {client.name}
                    </p>
                    {client.company && (
                      <span className="text-xs text-slate-500">
                        · {client.company}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-xs text-slate-500">
                    {[client.email, client.address].filter(Boolean).join(' · ') ||
                      'No email or address saved'}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onUseClient(client)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
                  >
                    <FileText className="h-3.5 w-3.5 text-slate-500" />
                    Use in Invoice
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(client)}
                    className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
                    title="Edit client"
                    aria-label={`Edit ${client.name}`}
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteClient(client)}
                    className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                    title="Delete client"
                    aria-label={`Delete ${client.name}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
