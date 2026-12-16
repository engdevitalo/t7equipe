import React, { useEffect, useMemo, useState } from 'react';
import {
  Wrench, LayoutDashboard, Warehouse, Users, ClipboardList, Shield,
  LogOut, Plus, Search, Download, CheckCircle2, XCircle, Package, Eye, EyeOff
} from 'lucide-react';
import {
  supabase, toInternalEmail,
  type Profile, type Category, type Tool, type ToolRequest, type Movement, type GestorPermissions
} from './lib/supabase';
import { Modal } from './components/Modal';
import { SignaturePad } from './components/SignaturePad';

type Tab = 'painel' | 'almoxarifado' | 'equipe' | 'ferramentas' | 'solicitacoes' | 'acessos' | 'minha_caixa';
type AlmoxSubTab = 'equipamentos' | 'caixas' | 'historico';

const DEFAULT_GESTOR_PERMS: GestorPermissions = {
  deliver_tools: true,
  view_boxes: true,
  manage_requests: true,
  view_history: true,
  manage_catalog: true,
  delete_tools: true,
};

const DEFAULT_ALMOX_PERMS: GestorPermissions = {
  deliver_tools: true,
  view_boxes: true,
  manage_requests: true,
  view_history: true,
  manage_catalog: true,
  delete_tools: false,
};

export function App() {
  const [sessionUserId, setSessionUserId] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loadingAuth, setLoadingAuth] = useState(true);

  // Auth form
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  // App data
  const [tab, setTab] = useState<Tab>('painel');
  const [almoxSub, setAlmoxSub] = useState<AlmoxSubTab>('equipamentos');
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [tools, setTools] = useState<Tool[]>([]);
  const [requests, setRequests] = useState<ToolRequest[]>([]);
  const [movements, setMovements] = useState<Movement[]>([]);

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('Todos');
  const [catFilter, setCatFilter] = useState('Todas');

  // Modals
  const [newToolOpen, setNewToolOpen] = useState(false);
  const [newCatOpen, setNewCatOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [deleteCatTarget, setDeleteCatTarget] = useState<Category | null>(null);
  const [deleteToolTarget, setDeleteToolTarget] = useState<Tool | null>(null);
  const [deliverOpen, setDeliverOpen] = useState(false);
  const [requestOpen, setRequestOpen] = useState(false);
  const [receiptModal, setReceiptModal] = useState<Movement | null>(null);
  const [refuseTarget, setRefuseTarget] = useState<ToolRequest | null>(null);
  const [avatarTarget, setAvatarTarget] = useState<Profile | null>(null);
  const [avatarUrlInput, setAvatarUrlInput] = useState('');

  // Form states
  const [toolForm, setToolForm] = useState({ name: '', category_id: '', patrimony: '', serial_number: '', stock_location: 'Almoxarifado Central', description: '', photo_url: '' });
  const [deliverForm, setDeliverForm] = useState({ tool_id: '', to_user_id: '', location: '', receiver_sig: '', deliverer_sig: '' });
  const [reqForm, setReqForm] = useState({ tool_id: '', tool_name: '', quantity: 1, work_location: '', notes: '' });

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSessionUserId(data.session?.user.id ?? null);
      setLoadingAuth(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setSessionUserId(session?.user.id ?? null);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const loadAll = async (uid: string) => {
    const [{ data: me }, { data: profs }, { data: cats }, { data: tls }, { data: reqs }, { data: movs }] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', uid).single(),
      supabase.from('profiles').select('*').order('full_name'),
      supabase.from('categories').select('*').order('name'),
      supabase.from('tools').select('*').order('name'),
      supabase.from('tool_requests').select('*').order('created_at', { ascending: false }),
      supabase.from('movements').select('*').order('created_at', { ascending: false }).limit(100),
    ]);
    if (me) {
      setProfile(me as Profile);
      if (me.role === 'USUARIO') setTab('minha_caixa');
    }
    setProfiles((profs as Profile[]) ?? []);
    setCategories((cats as Category[]) ?? []);
    setTools((tls as Tool[]) ?? []);
    setRequests((reqs as ToolRequest[]) ?? []);
    setMovements((movs as Movement[]) ?? []);
  };

  useEffect(() => {
    if (sessionUserId) loadAll(sessionUserId);
    else setProfile(null);
  }, [sessionUserId]);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthBusy(true);
    try {
      const email = toInternalEmail(username);
      if (authMode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { username: username.trim().toLowerCase(), full_name: fullName.trim() || username.trim(), role: 'USUARIO' } },
        });
        if (error) throw error;
      }
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Erro ao autenticar');
    } finally {
      setAuthBusy(false);
    }
  };

  const can = (perm: keyof GestorPermissions) => {
    if (!profile) return false;
    if (profile.role === 'ADM') return true;
    if (profile.role === 'GESTOR' || profile.role === 'ALMOXARIFADO') {
      return Boolean(profile.permissions?.[perm]);
    }
    return false;
  };

  const profileMap = useMemo(() => new Map(profiles.map((p) => [p.id, p])), [profiles]);
  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c.name])), [categories]);

  const kpis = useMemo(() => ({
    inStock: tools.filter((t) => t.status === 'No almoxarifado').length,
    inField: tools.filter((t) => t.status === 'Em campo').length,
    maintenance: tools.filter((t) => ['Em manutenção', 'Danificado', 'Extraviado'].includes(t.status)).length,
    pendingReqs: requests.filter((r) => r.status === 'Pendente').length,
  }), [tools, requests]);

  const createCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    await supabase.from('categories').insert({ name: newCatName.trim() });
    setNewCatName('');
    setNewCatOpen(false);
    if (sessionUserId) loadAll(sessionUserId);
  };

  const deleteCategory = async (cat: Category) => {
    if (profile?.role !== 'ADM') return;
    await supabase.from('categories').delete().eq('id', cat.id);
    if (catFilter === cat.name) setCatFilter('Todas');
    setDeleteCatTarget(null);
    if (sessionUserId) loadAll(sessionUserId);
  };

  const deleteTool = async (tool: Tool) => {
    if (!can('delete_tools')) return;
    await supabase.from('tools').delete().eq('id', tool.id);
    setDeleteToolTarget(null);
    if (sessionUserId) loadAll(sessionUserId);
  };

  const createTool = async (e: React.FormEvent) => {
    e.preventDefault();
    const { data, error } = await supabase.from('tools').insert({
      name: toolForm.name,
      category_id: toolForm.category_id || null,
      patrimony: toolForm.patrimony || null,
      serial_number: toolForm.serial_number || null,
      stock_location: toolForm.stock_location,
      description: toolForm.description || null,
      photo_url: toolForm.photo_url || null,
      status: 'No almoxarifado',
    }).select().single();
    if (!error && data) {
      await supabase.from('movements').insert({
        tool_id: data.id,
        tool_name: data.name,
        type: 'Cadastro',
        to_label: data.stock_location,
        location: data.stock_location,
        created_by: profile?.id,
      });
      setNewToolOpen(false);
      setToolForm({ name: '', category_id: '', patrimony: '', serial_number: '', stock_location: 'Almoxarifado Central', description: '', photo_url: '' });
      if (sessionUserId) loadAll(sessionUserId);
    }
  };

  const deliverTool = async (e: React.FormEvent) => {
    e.preventDefault();
    const tool = tools.find((t) => t.id === deliverForm.tool_id);
    const target = profileMap.get(deliverForm.to_user_id);
    if (!tool || !target) return;

    const code = Math.random().toString(16).slice(2, 10).toUpperCase();
    await supabase.from('tools').update({
      status: 'Em campo',
      holder_id: target.id,
      field_location: deliverForm.location,
    }).eq('id', tool.id);

    await supabase.from('movements').insert({
      tool_id: tool.id,
      tool_name: tool.name,
      type: 'Entrega',
      from_label: 'Almoxarifado',
      to_user_id: target.id,
      to_label: target.full_name,
      location: deliverForm.location,
      receipt_code: code,
      receiver_signature: deliverForm.receiver_sig || null,
      deliverer_signature: deliverForm.deliverer_sig || null,
      created_by: profile?.id,
    });

    setDeliverOpen(false);
    setDeliverForm({ tool_id: '', to_user_id: '', location: '', receiver_sig: '', deliverer_sig: '' });
    if (sessionUserId) loadAll(sessionUserId);
  };

  const returnTool = async (tool: Tool) => {
    const holder = tool.holder_id ? profileMap.get(tool.holder_id) : null;
    await supabase.from('tools').update({
      status: 'No almoxarifado',
      holder_id: null,
      field_location: null,
    }).eq('id', tool.id);

    await supabase.from('movements').insert({
      tool_id: tool.id,
      tool_name: tool.name,
      type: 'Devolução',
      from_user_id: holder?.id ?? null,
      from_label: holder?.full_name ?? 'Campo',
      to_label: tool.stock_location ?? 'Almoxarifado Central',
      location: tool.stock_location ?? 'Almoxarifado Central',
      created_by: profile?.id,
    });
    if (sessionUserId) loadAll(sessionUserId);
  };

  const submitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    const selectedTool = tools.find((t) => t.id === reqForm.tool_id);
    await supabase.from('tool_requests').insert({
      requester_id: profile.id,
      tool_id: selectedTool?.id ?? null,
      tool_name: selectedTool?.name ?? reqForm.tool_name,
      quantity: reqForm.quantity,
      work_location: reqForm.work_location,
      notes: reqForm.notes,
      status: 'Pendente',
    });
    setRequestOpen(false);
    setReqForm({ tool_id: '', tool_name: '', quantity: 1, work_location: '', notes: '' });
    if (sessionUserId) loadAll(sessionUserId);
  };

  const handleRequestAction = async (req: ToolRequest, status: 'Aprovada' | 'Recusada') => {
    await supabase.from('tool_requests').update({ status, handled_by: profile?.id }).eq('id', req.id);
    setRefuseTarget(null);
    if (sessionUserId) loadAll(sessionUserId);
  };

  const exportCsv = () => {
    const rows = [
      ['Data', 'Tipo', 'Item', 'De', 'Para', 'Local', 'Comprovante'],
      ...movements.map((m) => [
        new Date(m.created_at).toLocaleString('pt-BR'),
        m.type,
        m.tool_name,
        m.from_label ?? '',
        m.to_label ?? '',
        m.location ?? '',
        m.receipt_code ?? '',
      ]),
    ];
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `movimentacoes-tech7.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const updateUserRole = async (userId: string, role: Profile['role']) => {
    const perms =
      role === 'GESTOR'
        ? DEFAULT_GESTOR_PERMS
        : role === 'ALMOXARIFADO'
          ? DEFAULT_ALMOX_PERMS
          : {
              deliver_tools: false, view_boxes: false, manage_requests: false, view_history: false, manage_catalog: false, delete_tools: false,
            };
    await supabase.from('profiles').update({ role, permissions: perms }).eq('id', userId);
    if (sessionUserId) loadAll(sessionUserId);
  };

  const saveAvatar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!avatarTarget) return;
    await supabase.from('profiles').update({ avatar_url: avatarUrlInput.trim() || null }).eq('id', avatarTarget.id);
    setAvatarTarget(null);
    setAvatarUrlInput('');
    if (sessionUserId) loadAll(sessionUserId);
  };

  const handleAvatarFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setAvatarUrlInput(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const toggleGestorPerm = async (user: Profile, key: keyof GestorPermissions) => {
    const updated = { ...user.permissions, [key]: !user.permissions?.[key] };
    await supabase.from('profiles').update({ permissions: updated }).eq('id', user.id);
    if (sessionUserId) loadAll(sessionUserId);
  };

  if (loadingAuth) {
    return <div className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-400">Carregando...</div>;
  }

  if (!sessionUserId || !profile) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-8 shadow-2xl">
          <div className="mb-6 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-500/20 text-sky-400">
              <Wrench className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-white">Tech7 · Ferramentas</h1>
              <p className="text-xs text-slate-400">Controle de Almoxarifado e Equipe</p>
            </div>
          </div>

          <div className="mb-5 grid grid-cols-2 gap-2 rounded-lg bg-slate-950 p-1">
            <button
              type="button"
              onClick={() => setAuthMode('login')}
              className={`rounded-md py-2 text-sm font-medium ${authMode === 'login' ? 'bg-sky-600 text-white' : 'text-slate-400'}`}
            >
              Entrar
            </button>
            <button
              type="button"
              onClick={() => setAuthMode('signup')}
              className={`rounded-md py-2 text-sm font-medium ${authMode === 'signup' ? 'bg-sky-600 text-white' : 'text-slate-400'}`}
            >
              Primeiro acesso
            </button>
          </div>

          <form onSubmit={handleAuth} className="space-y-4">
            {authMode === 'signup' && (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">Nome completo</label>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-sky-500 focus:outline-none"
                  placeholder="Ex: João Silva"
                />
              </div>
            )}
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Usuário ou E-mail</label>
              <input
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-sky-500 focus:outline-none"
                placeholder="ex: admin"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Senha</label>
              <div className="relative">
                <input
                  required
                  type={showPass ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 pr-10 text-sm text-white focus:border-sky-500 focus:outline-none"
                  placeholder="••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPass(!showPass)}
                  aria-label="Mostrar senha"
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-white"
                >
                  {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            {authError && <p className="rounded-lg bg-rose-500/10 p-2.5 text-xs text-rose-400">{authError}</p>}
            <button
              disabled={authBusy}
              className="w-full rounded-lg bg-sky-600 py-2.5 text-sm font-semibold text-white hover:bg-sky-500 disabled:opacity-50"
            >
              {authBusy ? 'Aguarde...' : authMode === 'login' ? 'Entrar na minha conta' : 'Criar minha conta'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const navItems: { id: Tab; label: string; icon: React.ReactNode; visible: boolean; badge?: number }[] = [
    { id: 'painel', label: 'Painel', icon: <LayoutDashboard className="h-4 w-4" />, visible: profile.role !== 'USUARIO' },
    { id: 'almoxarifado', label: 'Almoxarifado', icon: <Warehouse className="h-4 w-4" />, visible: can('view_boxes') || can('view_history') || profile.role === 'ADM' },
    { id: 'equipe', label: 'Equipe', icon: <Users className="h-4 w-4" />, visible: can('deliver_tools') || profile.role === 'ADM' },
    { id: 'ferramentas', label: 'Ferramentas', icon: <Wrench className="h-4 w-4" />, visible: can('manage_catalog') || profile.role === 'ADM' },
    { id: 'solicitacoes', label: 'Solicitações', icon: <ClipboardList className="h-4 w-4" />, visible: can('manage_requests') || profile.role === 'ADM', badge: kpis.pendingReqs },
    { id: 'acessos', label: 'Acessos', icon: <Shield className="h-4 w-4" />, visible: profile.role === 'ADM' },
    { id: 'minha_caixa', label: 'Minha Caixa', icon: <Package className="h-4 w-4" />, visible: profile.role === 'USUARIO' },
  ];

  const myTools = tools.filter((t) => t.holder_id === profile.id);
  const myRequests = requests.filter((r) => r.requester_id === profile.id);

  const filteredTools = tools.filter((t) => {
    const matchSearch = !search || t.name.toLowerCase().includes(search.toLowerCase()) || (t.patrimony ?? '').toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter === 'Todos' || t.status === statusFilter;
    const matchCat = catFilter === 'Todas' || categoryMap.get(t.category_id ?? '') === catFilter;
    return matchSearch && matchStatus && matchCat;
  });

  return (
    <div className="min-h-screen text-slate-100">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-slate-900/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-500/20 text-sky-400">
              <Wrench className="h-5 w-5" />
            </div>
            <div>
              <span className="font-bold text-white">Tech7</span>
              <span className="ml-2 rounded-full bg-slate-800 px-2 py-0.5 text-xs font-medium text-sky-400">
                {profile.role}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-sm text-slate-300">{profile.full_name}</span>
            <button
              onClick={() => supabase.auth.signOut()}
              className="flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800"
            >
              <LogOut className="h-3.5 w-3.5" /> Sair
            </button>
          </div>
        </div>

        {/* Nav */}
        <nav className="mx-auto flex max-w-7xl flex-wrap gap-1 px-4 pb-2">
          {navItems.filter((n) => n.visible).map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition ${
                tab === item.id ? 'bg-sky-600 text-white' : 'text-slate-400 hover:bg-slate-800 hover:text-white'
              }`}
            >
              {item.icon}
              {item.label}
              {item.badge ? (
                <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {item.badge}
                </span>
              ) : null}
            </button>
          ))}
        </nav>
      </header>

      {/* Main */}
      <main className="mx-auto max-w-7xl p-4 sm:p-6">
        {tab === 'painel' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <KpiCard title="No almoxarifado" value={kpis.inStock} color="text-emerald-400" />
              <KpiCard title="Em campo" value={kpis.inField} color="text-sky-400" />
              <KpiCard title="Manutenção / Avaria" value={kpis.maintenance} color="text-amber-400" />
              <KpiCard title="Solicitações pendentes" value={kpis.pendingReqs} color="text-rose-400" />
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-white">Últimas movimentações</h2>
                {can('deliver_tools') && (
                  <button
                    onClick={() => setDeliverOpen(true)}
                    className="flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-500"
                  >
                    <Plus className="h-4 w-4" /> Entregar ferramenta
                  </button>
                )}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-800 text-xs uppercase text-slate-400">
                    <tr>
                      <th className="py-2 pr-4">Data</th>
                      <th className="py-2 pr-4">Tipo</th>
                      <th className="py-2 pr-4">Item</th>
                      <th className="py-2 pr-4">De → Para</th>
                      <th className="py-2 pr-4">Local</th>
                      <th className="py-2">Documento</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {movements.slice(0, 12).map((m) => (
                      <tr key={m.id}>
                        <td className="py-2.5 pr-4 text-xs text-slate-400">{new Date(m.created_at).toLocaleDateString('pt-BR')}</td>
                        <td className="py-2.5 pr-4 font-medium text-sky-400">{m.type}</td>
                        <td className="py-2.5 pr-4 text-white">{m.tool_name}</td>
                        <td className="py-2.5 pr-4 text-slate-300">{m.from_label ?? '-'} → {m.to_label ?? '-'}</td>
                        <td className="py-2.5 pr-4 text-slate-400">{m.location ?? '-'}</td>
                        <td className="py-2.5">
                          {m.receipt_code && (
                            <button
                              onClick={() => setReceiptModal(m)}
                              className="rounded bg-slate-800 px-2.5 py-1 text-xs text-sky-400 hover:bg-slate-700"
                            >
                              Comprovante
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                    {movements.length === 0 && (
                      <tr><td colSpan={6} className="py-6 text-center text-slate-500">Nenhuma movimentação registrada.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {tab === 'almoxarifado' && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {(['equipamentos', 'caixas', 'historico'] as AlmoxSubTab[]).map((s) => (
                <button
                  key={s}
                  onClick={() => setAlmoxSub(s)}
                  className={`rounded-lg px-3 py-1.5 text-sm font-medium capitalize ${
                    almoxSub === s ? 'bg-sky-600 text-white' : 'bg-slate-900 text-slate-400 hover:text-white'
                  }`}
                >
                  {s === 'historico' ? 'Histórico' : s}
                </button>
              ))}
            </div>

            {almoxSub === 'equipamentos' && (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-3">
                  <div className="relative flex-1 min-w-[220px]">
                    <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Buscar por nome ou patrimônio..."
                      className="w-full rounded-lg border border-slate-800 bg-slate-900 py-2 pl-9 pr-3 text-sm text-white focus:border-sky-500 focus:outline-none"
                    />
                  </div>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-white"
                  >
                    <option>Todos</option>
                    <option>No almoxarifado</option>
                    <option>Em campo</option>
                    <option>Em manutenção</option>
                    <option>Danificado</option>
                    <option>Extraviado</option>
                  </select>
                </div>

                <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="border-b border-slate-800 bg-slate-950/60 uppercase text-slate-400">
                      <tr>
                        <th className="border-r border-slate-800 px-3 py-2">Item</th>
                        <th className="border-r border-slate-800 px-3 py-2">Categoria</th>
                        <th className="border-r border-slate-800 px-3 py-2">Patrimônio</th>
                        <th className="border-r border-slate-800 px-3 py-2">Situação</th>
                        <th className="border-r border-slate-800 px-3 py-2">Responsável / Local</th>
                        <th className="px-3 py-2">Ação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {filteredTools.map((t) => {
                        const holder = t.holder_id ? profileMap.get(t.holder_id) : null;
                        return (
                          <tr key={t.id} className="hover:bg-slate-800/40">
                            <td className="border-r border-slate-800 px-3 py-1.5 font-medium text-white">{t.name}</td>
                            <td className="border-r border-slate-800 px-3 py-1.5 text-slate-300">{categoryMap.get(t.category_id ?? '') ?? 'Geral'}</td>
                            <td className="border-r border-slate-800 px-3 py-1.5 text-slate-400">{t.patrimony ?? 'S/N'}</td>
                            <td className="border-r border-slate-800 px-3 py-1.5 text-sky-400">{t.status}</td>
                            <td className="border-r border-slate-800 px-3 py-1.5 text-slate-300">
                              {holder ? `${holder.full_name} (${t.field_location ?? 'Campo'})` : (t.stock_location ?? 'Almoxarifado')}
                            </td>
                            <td className="px-3 py-1.5">
                              {t.status === 'Em campo' && can('deliver_tools') ? (
                                <button
                                  onClick={() => returnTool(t)}
                                  className="rounded border border-slate-700 px-2 py-0.5 text-[11px] text-slate-200 hover:bg-slate-800"
                                >
                                  Devolver
                                </button>
                              ) : (
                                <span className="text-slate-600">-</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {almoxSub === 'caixas' && (
              <div className="grid gap-4 md:grid-cols-2">
                {profiles.map((p) => {
                  const held = tools.filter((t) => t.holder_id === p.id);
                  return (
                    <div key={p.id} className="rounded-xl border border-slate-800 bg-slate-900 p-4">
                      <div className="mb-3 flex items-center justify-between">
                        <div>
                          <h3 className="font-semibold text-white">Caixa de {p.full_name}</h3>
                          <p className="text-xs text-slate-400">{p.job_title ?? p.role} · {held.length} itens</p>
                        </div>
                        <span className={`rounded-full px-2.5 py-0.5 text-xs ${p.status === 'Em obra' ? 'bg-amber-500/20 text-amber-400' : 'bg-emerald-500/20 text-emerald-400'}`}>
                          {p.status}
                        </span>
                      </div>
                      {held.length === 0 ? (
                        <p className="text-xs text-slate-500">Nenhuma ferramenta na caixa.</p>
                      ) : (
                        <ul className="space-y-2">
                          {held.map((t) => (
                            <li key={t.id} className="flex items-center justify-between rounded-lg bg-slate-950 px-3 py-2 text-xs">
                              <span className="text-white">{t.name}</span>
                              <span className="text-slate-400">{t.field_location ?? 'Em campo'}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {almoxSub === 'historico' && (
              <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
                <div className="mb-4 flex items-center justify-between">
                  <h3 className="font-semibold text-white">Histórico completo</h3>
                  <button
                    onClick={exportCsv}
                    className="flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-700"
                  >
                    <Download className="h-4 w-4" /> Relatório CSV
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-800 text-xs uppercase text-slate-400">
                      <tr>
                        <th className="py-2 pr-4">Data</th>
                        <th className="py-2 pr-4">Tipo</th>
                        <th className="py-2 pr-4">Item</th>
                        <th className="py-2 pr-4">De → Para</th>
                        <th className="py-2">Local</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {movements.map((m) => (
                        <tr key={m.id}>
                          <td className="py-2 pr-4 text-xs text-slate-400">{new Date(m.created_at).toLocaleString('pt-BR')}</td>
                          <td className="py-2 pr-4 text-sky-400">{m.type}</td>
                          <td className="py-2 pr-4 text-white">{m.tool_name}</td>
                          <td className="py-2 pr-4 text-slate-300">{m.from_label ?? '-'} → {m.to_label ?? '-'}</td>
                          <td className="py-2 text-slate-400">{m.location ?? '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'equipe' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-white">Equipe e Ferramentas em Campo</h2>
              <button
                onClick={() => setDeliverOpen(true)}
                className="flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-500"
              >
                <Plus className="h-4 w-4" /> Entregar ferramenta
              </button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {profiles.map((p) => {
                const held = tools.filter((t) => t.holder_id === p.id);
                const initials = p.full_name
                  .split(' ')
                  .map((w) => w[0])
                  .slice(0, 2)
                  .join('')
                  .toUpperCase();
                return (
                  <div key={p.id} className="rounded-xl border border-slate-800 bg-slate-900 p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {p.avatar_url ? (
                          <img
                            src={p.avatar_url}
                            alt={p.full_name}
                            className="h-11 w-11 shrink-0 rounded-full border border-slate-700 object-cover"
                          />
                        ) : (
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-sky-500/20 text-sm font-bold text-sky-400">
                            {initials}
                          </div>
                        )}
                        <div className="min-w-0">
                          <h3 className="truncate font-semibold text-white">{p.full_name}</h3>
                          <p className="truncate text-xs text-slate-400">@{p.username} · {p.job_title ?? p.role}</p>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-full bg-slate-800 px-2.5 py-0.5 text-xs text-sky-400">{held.length} itens</span>
                    </div>
                    {(profile.role === 'ADM' || profile.id === p.id) && (
                      <button
                        type="button"
                        onClick={() => {
                          setAvatarTarget(p);
                          setAvatarUrlInput(p.avatar_url ?? '');
                        }}
                        className="mt-3 text-xs text-sky-400 hover:underline"
                      >
                        Alterar avatar
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'ferramentas' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-white">Catálogo de Ferramentas ({tools.length})</h2>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => setNewCatOpen(true)}
                  className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
                >
                  <Plus className="h-4 w-4" /> Nova categoria
                </button>
                <button
                  onClick={() => setNewToolOpen(true)}
                  className="flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-500"
                >
                  <Plus className="h-4 w-4" /> Nova ferramenta
                </button>
              </div>
            </div>
            <div className="relative max-w-md">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Busca rápida pelo nome da ferramenta ou patrimônio..."
                className="w-full rounded-lg border border-slate-800 bg-slate-900 py-2 pl-9 pr-3 text-sm text-white focus:border-sky-500 focus:outline-none"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => setCatFilter('Todas')}
                className={`rounded-full px-3 py-1 text-xs font-medium ${
                  catFilter === 'Todas' ? 'bg-sky-600 text-white' : 'bg-slate-900 text-slate-400 hover:text-white'
                }`}
              >
                Todas
              </button>
              {categories.map((c) => (
                <div
                  key={c.id}
                  className={`flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium ${
                    catFilter === c.name ? 'bg-sky-600 text-white' : 'bg-slate-900 text-slate-400 hover:text-white'
                  }`}
                >
                  <button onClick={() => setCatFilter(c.name)}>{c.name}</button>
                  {profile.role === 'ADM' && (
                    <button
                      type="button"
                      onClick={() => setDeleteCatTarget(c)}
                      title={`Excluir categoria ${c.name}`}
                      className="ml-1 rounded-full p-0.5 text-slate-400 hover:bg-rose-500/20 hover:text-rose-400"
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filteredTools.map((t) => {
                const sameNameTools = tools.filter((item) => item.name === t.name);
                const inStockCount = sameNameTools.filter((item) => item.status === 'No almoxarifado').length;
                const inFieldItems = sameNameTools.filter((item) => item.status === 'Em campo');
                const catName = categoryMap.get(t.category_id ?? '') ?? 'Geral';
                const fallbackImg = `https://api.dicebear.com/9.x/shapes/svg?seed=${encodeURIComponent(t.name)}&backgroundColor=0f172a`;
                return (
                  <div key={t.id} className="flex gap-3 rounded-xl border border-slate-800 bg-slate-900 p-3">
                    <div className="h-28 w-28 shrink-0 overflow-hidden rounded-lg border border-slate-800 bg-slate-950">
                      <img
                        src={t.photo_url || fallbackImg}
                        alt={t.name}
                        className="h-full w-full scale-110 object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-sky-400">
                          {catName}
                        </span>
                        {can('delete_tools') && (
                          <button
                            type="button"
                            onClick={() => setDeleteToolTarget(t)}
                            title={`Excluir ${t.name}`}
                            className="rounded px-1.5 py-0.5 text-[11px] text-rose-400 hover:bg-rose-500/20"
                          >
                            Excluir
                          </button>
                        )}
                      </div>
                      <h3 className="mt-1 truncate font-semibold text-white">{t.name}</h3>
                      <p className="text-[11px] text-slate-400">
                        Pat: {t.patrimony ?? 'S/N'} · <span className="text-sky-400">{t.status}</span>
                      </p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px]">
                        <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-emerald-400">
                          Estoque: {inStockCount}
                        </span>
                        <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-400">
                          Campo: {inFieldItems.length}
                        </span>
                      </div>
                      {inFieldItems.length > 0 && (
                        <div className="mt-1.5 truncate rounded bg-slate-950 px-2 py-1 text-[11px] text-slate-300">
                          <span className="font-semibold text-slate-400">Com: </span>
                          {inFieldItems
                            .map((item) => {
                              const h = item.holder_id ? profileMap.get(item.holder_id) : null;
                              return h ? `${h.full_name}${item.field_location ? ` (${item.field_location})` : ''}` : 'Técnico';
                            })
                            .join(', ')}
                        </div>
                      )}
                      {t.description && <p className="mt-1.5 line-clamp-2 text-[11px] text-slate-400">{t.description}</p>}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'solicitacoes' && (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold text-white">Solicitações Pendentes</h2>
            <div className="grid gap-3">
              {requests.map((r) => {
                const reqUser = profileMap.get(r.requester_id);
                return (
                  <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900 p-4">
                    <div>
                      <h3 className="font-semibold text-white">{r.tool_name} (x{r.quantity})</h3>
                      <p className="text-xs text-slate-400">
                        Solicitado por: {reqUser?.full_name ?? 'Usuário'} · Obra: {r.work_location ?? '-'} · Status: <span className="text-sky-400">{r.status}</span>
                      </p>
                      {r.notes && <p className="mt-1 text-xs text-slate-300">{r.notes}</p>}
                    </div>
                    {r.status === 'Pendente' && (
                      <div className="flex gap-2">
                        <button
                          onClick={() => handleRequestAction(r, 'Aprovada')}
                          className="flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                        >
                          <CheckCircle2 className="h-4 w-4" /> Aprovar
                        </button>
                        <button
                          onClick={() => setRefuseTarget(r)}
                          className="flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
                        >
                          <XCircle className="h-4 w-4" /> Recusar
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
              {requests.length === 0 && <p className="text-sm text-slate-500">Nenhuma solicitação encontrada.</p>}
            </div>
          </div>
        )}

        {tab === 'acessos' && profile.role === 'ADM' && (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold text-white">Controle de Acessos e Permissões</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-slate-800 bg-slate-900 p-3 text-xs">
                <p className="font-bold text-sky-400">ADM (Admin)</p>
                <p className="mt-1 text-slate-400">Acesso total ao sistema, usuários e exclusões.</p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900 p-3 text-xs">
                <p className="font-bold text-emerald-400">GESTOR</p>
                <p className="mt-1 text-slate-400">Quase tudo, com permissões ajustáveis pelo ADM.</p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900 p-3 text-xs">
                <p className="font-bold text-amber-400">ALMOXARIFADO</p>
                <p className="mt-1 text-slate-400">Coloca e tira ferramentas com assinatura; não exclui.</p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900 p-3 text-xs">
                <p className="font-bold text-slate-300">USUARIO</p>
                <p className="mt-1 text-slate-400">Só solicita ferramentas e vê a própria caixa.</p>
              </div>
            </div>
            <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900 p-4">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-800 text-xs uppercase text-slate-400">
                  <tr>
                    <th className="py-2 pr-4">Nome</th>
                    <th className="py-2 pr-4">Usuário</th>
                    <th className="py-2 pr-4">Perfil</th>
                    <th className="py-2">O que pode fazer</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {profiles.map((u) => (
                    <tr key={u.id}>
                      <td className="py-3 pr-4 font-medium text-white">{u.full_name}</td>
                      <td className="py-3 pr-4 text-slate-400">@{u.username}</td>
                      <td className="py-3 pr-4">
                        {u.username === 'admin' || u.id === profile.id ? (
                          <span className="rounded bg-sky-500/20 px-2.5 py-1 text-xs font-semibold text-sky-400">
                            {u.role} (Protegido)
                          </span>
                        ) : (
                          <select
                            value={u.role}
                            onChange={(e) => updateUserRole(u.id, e.target.value as Profile['role'])}
                            className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white"
                          >
                            <option value="ADM">ADM</option>
                            <option value="GESTOR">GESTOR</option>
                            <option value="ALMOXARIFADO">ALMOXARIFADO</option>
                            <option value="USUARIO">USUARIO</option>
                          </select>
                        )}
                      </td>
                      <td className="py-3">
                        {u.role === 'GESTOR' || u.role === 'ALMOXARIFADO' ? (
                          <div className="flex flex-wrap gap-2">
                            {([
                              ['deliver_tools', 'Entregar / Tirar'],
                              ['manage_catalog', 'Colocar Ferramentas'],
                              ['view_boxes', 'Ver Caixas'],
                              ['manage_requests', 'Solicitações'],
                              ['view_history', 'Histórico'],
                              ['delete_tools', 'Excluir'],
                            ] as [keyof GestorPermissions, string][]).map(([k, label]) => (
                              <label key={k} className="flex items-center gap-1 text-xs text-slate-300">
                                <input
                                  type="checkbox"
                                  checked={Boolean(u.permissions?.[k])}
                                  onChange={() => toggleGestorPerm(u, k)}
                                />
                                {label}
                              </label>
                            ))}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-500">{u.role === 'ADM' ? 'Acesso total' : 'Apenas própria caixa e solicitações'}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'minha_caixa' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-white">Minha Caixa de Ferramentas</h2>
                <p className="text-xs text-slate-400">Ferramentas atualmente sob sua responsabilidade</p>
              </div>
              <button
                onClick={() => setRequestOpen(true)}
                className="flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-500"
              >
                <Plus className="h-4 w-4" /> Solicitar ferramenta
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {myTools.map((t) => (
                <div key={t.id} className="rounded-xl border border-slate-800 bg-slate-900 p-4">
                  <h3 className="font-semibold text-white">{t.name}</h3>
                  <p className="text-xs text-slate-400">Patrimônio: {t.patrimony ?? 'S/N'}</p>
                  <p className="mt-2 text-xs text-sky-400">Local: {t.field_location ?? 'Em posse'}</p>
                </div>
              ))}
              {myTools.length === 0 && (
                <p className="text-sm text-slate-500">Você não possui ferramentas vinculadas no momento.</p>
              )}
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
              <h3 className="mb-3 font-semibold text-white">Minhas Solicitações</h3>
              <div className="space-y-2">
                {myRequests.map((r) => (
                  <div key={r.id} className="flex items-center justify-between rounded-lg bg-slate-950 px-3 py-2 text-xs">
                    <span className="text-white">{r.tool_name} (x{r.quantity}) — {r.work_location ?? '-'}</span>
                    <span className="font-semibold text-sky-400">{r.status}</span>
                  </div>
                ))}
                {myRequests.length === 0 && <p className="text-xs text-slate-500">Nenhuma solicitação feita.</p>}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Modal Nova Categoria */}
      <Modal open={newCatOpen} onClose={() => setNewCatOpen(false)} title="Nova Categoria">
        <form onSubmit={createCategory} className="space-y-3">
          <input
            required
            placeholder="Nome da categoria (ex: Segurança)"
            value={newCatName}
            onChange={(e) => setNewCatName(e.target.value)}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          />
          <button className="w-full rounded-lg bg-sky-600 py-2 text-sm font-semibold text-white hover:bg-sky-500">
            Criar categoria
          </button>
        </form>
      </Modal>

      {/* Modal Alterar Avatar */}
      <Modal open={Boolean(avatarTarget)} onClose={() => setAvatarTarget(null)} title={`Avatar · ${avatarTarget?.full_name ?? ''}`}>
        <form onSubmit={saveAvatar} className="space-y-3">
          {avatarUrlInput && (
            <div className="flex justify-center">
              <img src={avatarUrlInput} alt="Prévia" className="h-20 w-20 rounded-full border border-slate-700 object-cover" />
            </div>
          )}
          <div>
            <label className="mb-1.5 block text-xs text-slate-400">Foto do celular ou computador</label>
            <label className="flex cursor-pointer items-center justify-center rounded-lg border border-dashed border-sky-500/60 bg-slate-950 px-4 py-3 text-xs font-medium text-sky-400 hover:bg-slate-900">
              <span>Selecionar imagem do celular / computador</span>
              <input type="file" accept="image/*" onChange={handleAvatarFile} className="hidden" />
            </label>
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-400">Ou colar URL da foto</label>
            <input
              placeholder="https://..."
              value={avatarUrlInput}
              onChange={(e) => setAvatarUrlInput(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setAvatarTarget(null)} className="rounded-lg border border-slate-700 px-4 py-2 text-xs text-slate-300">Cancelar</button>
            <button className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500">Salvar avatar</button>
          </div>
        </form>
      </Modal>

      {/* Modal Confirmar Exclusão de Categoria (ADM) */}
      <Modal open={Boolean(deleteCatTarget)} onClose={() => setDeleteCatTarget(null)} title="Excluir Categoria">
        <p className="mb-4 text-sm text-slate-300">
          Tem certeza que deseja excluir a categoria <strong className="text-white">{deleteCatTarget?.name}</strong>?
        </p>
        <div className="flex justify-end gap-2">
          <button onClick={() => setDeleteCatTarget(null)} className="rounded-lg border border-slate-700 px-4 py-2 text-xs text-slate-300">Cancelar</button>
          <button onClick={() => deleteCatTarget && deleteCategory(deleteCatTarget)} className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white">Excluir</button>
        </div>
      </Modal>

      {/* Modal Confirmar Exclusão de Ferramenta */}
      <Modal open={Boolean(deleteToolTarget)} onClose={() => setDeleteToolTarget(null)} title="Excluir Ferramenta">
        <p className="mb-4 text-sm text-slate-300">
          Tem certeza que deseja excluir a ferramenta <strong className="text-white">{deleteToolTarget?.name}</strong>?
        </p>
        <div className="flex justify-end gap-2">
          <button onClick={() => setDeleteToolTarget(null)} className="rounded-lg border border-slate-700 px-4 py-2 text-xs text-slate-300">Cancelar</button>
          <button onClick={() => deleteToolTarget && deleteTool(deleteToolTarget)} className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white">Excluir</button>
        </div>
      </Modal>

      {/* Modal Nova Ferramenta */}
      <Modal open={newToolOpen} onClose={() => setNewToolOpen(false)} title="Cadastrar Nova Ferramenta">
        <form onSubmit={createTool} className="space-y-3">
          <input required placeholder="Nome da ferramenta" value={toolForm.name} onChange={(e) => setToolForm({ ...toolForm, name: e.target.value })} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white" />
          <select value={toolForm.category_id} onChange={(e) => setToolForm({ ...toolForm, category_id: e.target.value })} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white">
            <option value="">Selecione a categoria</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <input placeholder="Patrimônio" value={toolForm.patrimony} onChange={(e) => setToolForm({ ...toolForm, patrimony: e.target.value })} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white" />
            <input placeholder="Nº de série" value={toolForm.serial_number} onChange={(e) => setToolForm({ ...toolForm, serial_number: e.target.value })} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white" />
          </div>
          <input placeholder="Local no estoque" value={toolForm.stock_location} onChange={(e) => setToolForm({ ...toolForm, stock_location: e.target.value })} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white" />
          <input placeholder="URL da foto (opcional)" value={toolForm.photo_url} onChange={(e) => setToolForm({ ...toolForm, photo_url: e.target.value })} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white" />
          <textarea placeholder="Descrição" value={toolForm.description} onChange={(e) => setToolForm({ ...toolForm, description: e.target.value })} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white" />
          <button className="w-full rounded-lg bg-sky-600 py-2 text-sm font-semibold text-white hover:bg-sky-500">Cadastrar</button>
        </form>
      </Modal>

      {/* Modal Entregar Ferramenta */}
      <Modal open={deliverOpen} onClose={() => setDeliverOpen(false)} title="Entregar Ferramenta">
        <form onSubmit={deliverTool} className="space-y-3">
          <select required value={deliverForm.tool_id} onChange={(e) => setDeliverForm({ ...deliverForm, tool_id: e.target.value })} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white">
            <option value="">Selecione a ferramenta disponível</option>
            {tools.filter((t) => t.status === 'No almoxarifado').map((t) => (
              <option key={t.id} value={t.id}>{t.name} ({t.patrimony ?? 'S/N'})</option>
            ))}
          </select>
          <select required value={deliverForm.to_user_id} onChange={(e) => setDeliverForm({ ...deliverForm, to_user_id: e.target.value })} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white">
            <option value="">Selecione o técnico</option>
            {profiles.map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}
          </select>
          <input required placeholder="Obra / Cliente" value={deliverForm.location} onChange={(e) => setDeliverForm({ ...deliverForm, location: e.target.value })} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white" />
          <SignaturePad label="Assinatura de quem recebe" onChange={(sig) => setDeliverForm({ ...deliverForm, receiver_sig: sig })} />
          <SignaturePad label="Assinatura de quem entrega" onChange={(sig) => setDeliverForm({ ...deliverForm, deliverer_sig: sig })} />
          <button className="w-full rounded-lg bg-sky-600 py-2 text-sm font-semibold text-white hover:bg-sky-500">Confirmar entrega</button>
        </form>
      </Modal>

      {/* Modal Solicitar Ferramenta */}
      <Modal open={requestOpen} onClose={() => setRequestOpen(false)} title="Solicitar Ferramenta">
        <form onSubmit={submitRequest} className="space-y-3">
          <select value={reqForm.tool_id} onChange={(e) => setReqForm({ ...reqForm, tool_id: e.target.value })} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white">
            <option value="">Outra (digitar abaixo) ou escolher do catálogo</option>
            {tools.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
          {!reqForm.tool_id && (
            <input required placeholder="Nome da ferramenta desejada" value={reqForm.tool_name} onChange={(e) => setReqForm({ ...reqForm, tool_name: e.target.value })} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white" />
          )}
          <input required type="number" min={1} value={reqForm.quantity} onChange={(e) => setReqForm({ ...reqForm, quantity: Number(e.target.value) })} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white" />
          <input required placeholder="Obra / Local de uso" value={reqForm.work_location} onChange={(e) => setReqForm({ ...reqForm, work_location: e.target.value })} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white" />
          <textarea placeholder="Observações" value={reqForm.notes} onChange={(e) => setReqForm({ ...reqForm, notes: e.target.value })} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white" />
          <button className="w-full rounded-lg bg-sky-600 py-2 text-sm font-semibold text-white hover:bg-sky-500">Enviar solicitação</button>
        </form>
      </Modal>

      {/* Modal Confirmar Recusa */}
      <Modal open={Boolean(refuseTarget)} onClose={() => setRefuseTarget(null)} title="Confirmar Recusa">
        <p className="mb-4 text-sm text-slate-300">
          Tem certeza que deseja recusar a solicitação de <strong className="text-white">{refuseTarget?.tool_name}</strong>?
        </p>
        <div className="flex justify-end gap-2">
          <button onClick={() => setRefuseTarget(null)} className="rounded-lg border border-slate-700 px-4 py-2 text-xs text-slate-300">Cancelar</button>
          <button onClick={() => refuseTarget && handleRequestAction(refuseTarget, 'Recusada')} className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white">Recusar</button>
        </div>
      </Modal>

      {/* Modal Comprovante Digital */}
      <Modal open={Boolean(receiptModal)} onClose={() => setReceiptModal(null)} title={`Comprovante Digital · Nº ${receiptModal?.receipt_code ?? ''}`}>
        {receiptModal && (
          <div className="space-y-4 text-sm">
            <div className="rounded-lg bg-slate-950 p-3 text-xs text-slate-300">
              <p><strong>Item:</strong> {receiptModal.tool_name}</p>
              <p><strong>De:</strong> {receiptModal.from_label} → <strong>Para:</strong> {receiptModal.to_label}</p>
              <p><strong>Local:</strong> {receiptModal.location}</p>
              <p><strong>Data:</strong> {new Date(receiptModal.created_at).toLocaleString('pt-BR')}</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="mb-1 text-xs text-slate-400">Quem recebe</p>
                {receiptModal.receiver_signature ? <img src={receiptModal.receiver_signature} alt="Assinatura receptor" className="rounded border border-slate-800 bg-slate-950" /> : <p className="text-xs text-slate-500">Sem assinatura</p>}
              </div>
              <div>
                <p className="mb-1 text-xs text-slate-400">Quem entrega</p>
                {receiptModal.deliverer_signature ? <img src={receiptModal.deliverer_signature} alt="Assinatura entregador" className="rounded border border-slate-800 bg-slate-950" /> : <p className="text-xs text-slate-500">Sem assinatura</p>}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function KpiCard({ title, value, color }: { title: string; value: number; color: string }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
      <p className="text-xs text-slate-400">{title}</p>
      <p className={`mt-1 text-2xl font-bold ${color}`}>{value}</p>
    </div>
  );
}

export default App;
