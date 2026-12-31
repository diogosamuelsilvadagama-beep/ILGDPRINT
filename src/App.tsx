import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './lib/supabase'

type Product = {
  id: number
  name: string
  description: string
  category: string
  emoji: string
  price: number
  stock: number
  city: string | null
  seller_id: string
}

type CartItem = { product: Product; quantity: number }

type SellerApplication = {
  status: 'pending' | 'approved' | 'rejected'
  store_name: string
}

type Page = 'home' | 'shop' | 'cart' | 'seller' | 'account' | 'admin'

const money = (value: number) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [checkingSession, setCheckingSession] = useState(true)
  const [isAdmin, setIsAdmin] = useState(false)
  const [page, setPage] = useState<Page>('home')
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [products, setProducts] = useState<Product[]>([])
  const [cart, setCart] = useState<CartItem[]>([])
  const [customerName, setCustomerName] = useState('')
  const [deliveryAddress, setDeliveryAddress] = useState('')
  const [application, setApplication] = useState<SellerApplication | null>(null)
  const [storeName, setStoreName] = useState('')
  const [storeDescription, setStoreDescription] = useState('')
  const [contactEmail, setContactEmail] = useState('')
  const [productName, setProductName] = useState('')
  const [productPrice, setProductPrice] = useState('')
  const [productDescription, setProductDescription] = useState('')
  const [productCategory, setProductCategory] = useState('Geral')
  const [productStock, setProductStock] = useState('1')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setCheckingSession(false)
    })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
    })
    return () => listener.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    async function loadProducts() {
      const { data } = await supabase.from('products')
        .select('id,name,description,category,emoji,price,stock,city,seller_id')
        .eq('active', true).order('created_at', { ascending: false })
      setProducts((data ?? []) as Product[])
    }
    void loadProducts()
  }, [])

  useEffect(() => {
    let active = true
    async function loadRole() {
      if (!session?.user) { setIsAdmin(false); return }
      const { data } = await supabase.from('profiles').select('role').eq('user_id', session.user.id).maybeSingle()
      if (active) setIsAdmin(data?.role === 'admin')
    }
    void loadRole()
    return () => { active = false }
  }, [session])

  useEffect(() => {
    async function loadApplication() {
      if (!session?.user) {
        setApplication(null)
        return
      }
      const { data } = await supabase.from('seller_applications')
        .select('status,store_name').eq('user_id', session.user.id).maybeSingle()
      setApplication(data as SellerApplication | null)
    }
    void loadApplication()
  }, [session])

  async function submitAuth(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    const result = authMode === 'login'
      ? await supabase.auth.signInWithPassword({ email: email.trim(), password })
      : await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { display_name: displayName.trim() } },
        })
    setBusy(false)
    if (result.error) setMessage(result.error.message)
    else if (authMode === 'signup' && !result.data.session) setMessage('Cadastro criado! Confira seu e-mail para confirmar a conta.')
    else setMessage('')
  }

  async function submitSeller(event: FormEvent) {
    event.preventDefault()
    if (!session?.user) return
    setBusy(true)
    setMessage('')
    const { error } = await supabase.from('seller_applications').insert({
      user_id: session.user.id,
      store_name: storeName.trim(),
      description: storeDescription.trim(),
      contact_email: contactEmail.trim() || session.user.email,
      status: 'pending',
    })
    setBusy(false)
    if (error) setMessage(error.message)
    else {
      setApplication({ status: 'pending', store_name: storeName.trim() })
      setMessage('Solicitação enviada para análise.')
    }
  }

  async function publishProduct(event: FormEvent) {
    event.preventDefault()
    if (!session?.user || !productName.trim() || Number(productPrice) <= 0) return
    setBusy(true)
    setMessage('')
    const { error } = await supabase.from('products').insert({
      name: productName.trim(),
      price: Number(productPrice),
      description: productDescription.trim(),
      category: productCategory.trim() || 'Geral',
      stock: Math.max(0, Number(productStock) || 0),
      seller_id: session.user.id,
      active: true,
    })
    setBusy(false)
    if (error) setMessage(error.message)
    else {
      setProductName('')
      setProductPrice('')
      setProductDescription('')
      setProductStock('1')
      setMessage('Produto publicado na loja.')
      const { data } = await supabase.from('products')
        .select('id,name,description,category,emoji,price,stock,city,seller_id')
        .eq('active', true).order('created_at', { ascending: false })
      setProducts((data ?? []) as Product[])
    }
  }

  function addToCart(product: Product) {
    if (cart.length && cart[0].product.seller_id !== product.seller_id) {
      setMessage('Finalize um pedido por loja. Conclua ou esvazie o carrinho antes de escolher outro vendedor.')
      setPage('cart')
      return
    }
    setCart(current => {
      const existing = current.find(item => item.product.id === product.id)
      if (existing) {
        if (existing.quantity >= product.stock) {
          setMessage('Você já adicionou todo o estoque disponível deste produto.')
          return current
        }
        return current.map(item => item.product.id === product.id ? { ...item, quantity: item.quantity + 1 } : item)
      }
      if (product.stock < 1) {
        setMessage('Este produto está sem estoque.')
        return current
      }
      return [...current, { product, quantity: 1 }]
    })
    setMessage('Produto adicionado ao carrinho.')
  }

  async function checkout(event: FormEvent) {
    event.preventDefault()
    if (!cart.length) return
    setBusy(true)
    setMessage('')
    const { data, error } = await supabase.rpc('place_store_order', {
      p_customer_name: customerName.trim(),
      p_delivery_address: deliveryAddress.trim(),
      p_items: cart.map(item => ({ product_id: item.product.id, quantity: item.quantity })),
    })
    setBusy(false)
    if (error) setMessage(error.message)
    else {
      setCart([])
      setMessage(`Pedido #${data} registrado com sucesso!`)
    }
  }

  async function logout() {
    await supabase.auth.signOut()
    setPage('home')
  }

  if (checkingSession) return <main className="loading">Carregando ILGDPRINT...</main>

  if (!session) return (
    <main className="auth-screen">
      <section className="auth-card">
        <div className="brand-mark">IL</div>
        <p className="eyebrow">SUA LOJA, SEU ESPAÇO</p>
        <h1>ILGDPRINT</h1>
        <p className="muted">Compre, descubra e venda em um só lugar.</p>
        <div className="auth-switch">
          <button className={authMode === 'login' ? 'selected' : ''} onClick={() => setAuthMode('login')}>Entrar</button>
          <button className={authMode === 'signup' ? 'selected' : ''} onClick={() => setAuthMode('signup')}>Criar conta</button>
        </div>
        <form onSubmit={submitAuth} className="form-stack">
          {authMode === 'signup' && <label>Seu nome<input value={displayName} onChange={e => setDisplayName(e.target.value)} placeholder="Como podemos chamar você?" required /></label>}
          <label>E-mail<input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="voce@email.com" autoComplete="email" required /></label>
          <label>Senha<input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Mínimo de 6 caracteres" minLength={6} autoComplete={authMode === 'login' ? 'current-password' : 'new-password'} required /></label>
          <button className="primary-btn" disabled={busy}>{busy ? 'Aguarde...' : authMode === 'login' ? 'Entrar na minha conta' : 'Criar minha conta'}</button>
        </form>
        {message && <p className="notice">{message}</p>}
        <p className="auth-foot">Acesso seguro com Supabase.</p>
      </section>
    </main>
  )

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="wordmark" onClick={() => setPage('home')}><span className="brand-mini">IL</span> ILGDPRINT</button>
        <button className="profile-chip" onClick={() => setPage('account')}>{session.user.email?.slice(0, 1).toUpperCase()}</button>
      </header>
      <main className="content">
        {page === 'home' && <>
          <section className="hero">
            <span className="eyebrow light">BEM-VINDO À ILGDPRINT</span>
            <h1>Boas compras começam aqui.</h1>
            <p>Encontre produtos, conheça vendedores e descubra novidades.</p>
            <button className="light-btn" onClick={() => setPage('shop')}>Explorar loja <span>→</span></button>
          </section>
          <section className="section-heading"><div><span className="eyebrow">VITRINE</span><h2>Produtos recentes</h2></div><button className="text-btn" onClick={() => setPage('shop')}>Ver todos →</button></section>
          <ProductGrid products={products.slice(0, 4)} onAdd={addToCart} />
          <section className="seller-banner"><div><span className="eyebrow">VENDA NA ILGDPRINT</span><h2>Tenha sua própria vitrine.</h2><p>Solicite seu espaço de vendedor.</p></div><button className="primary-btn compact" onClick={() => setPage('seller')}>Quero vender</button></section>
        </>}
        {page === 'shop' && <>
          <span className="eyebrow">DESCUBRA</span><h1 className="page-title">Nossa loja</h1><p className="muted">Produtos disponíveis na ILGDPRINT.</p>
          <ProductGrid products={products} onAdd={addToCart} />
        </>}
        {page === 'cart' && <>
          <span className="eyebrow">SEU PEDIDO</span><h1 className="page-title">Carrinho</h1>
          {cart.length === 0 ? <section className="panel"><h2>Seu carrinho está vazio</h2><p className="muted">Adicione produtos da loja para montar seu pedido.</p><button className="primary-btn" onClick={() => setPage('shop')}>Explorar produtos</button></section> :
            <section className="panel cart-panel">
              {cart.map(item => <article className="cart-item" key={item.product.id}>
                <div><strong>{item.product.name}</strong><small>{money(Number(item.product.price))} cada · Estoque: {item.product.stock}</small></div>
                <div className="cart-controls">
                  <button type="button" onClick={() => setCart(current => current.map(row => row.product.id === item.product.id ? { ...row, quantity: Math.max(1, row.quantity - 1) } : row))}>−</button>
                  <span>{item.quantity}</span>
                  <button type="button" disabled={item.quantity >= item.product.stock} onClick={() => setCart(current => current.map(row => row.product.id === item.product.id ? { ...row, quantity: Math.min(row.product.stock, row.quantity + 1) } : row))}>+</button>
                  <button type="button" className="remove-item" onClick={() => setCart(current => current.filter(row => row.product.id !== item.product.id))}>Remover</button>
                </div>
              </article>)}
              <div className="cart-total"><span>Total</span><strong>{money(cart.reduce((sum, item) => sum + Number(item.product.price) * item.quantity, 0))}</strong></div>
              <form className="form-stack" onSubmit={checkout}>
                <label>Nome para o pedido<input value={customerName} onChange={e => setCustomerName(e.target.value)} minLength={2} required /></label>
                <label>Endereço de entrega<textarea value={deliveryAddress} onChange={e => setDeliveryAddress(e.target.value)} minLength={8} required placeholder="Informe o endereço completo para entrega." /></label>
                <button className="primary-btn" disabled={busy}>{busy ? 'Registrando pedido...' : 'Confirmar pedido'}</button>
              </form>
            </section>}
          {message && <p className="notice">{message}</p>}
        </>}
        {page === 'seller' && <>
          <span className="eyebrow">ÁREA DO VENDEDOR</span><h1 className="page-title">Venda com a gente</h1>
          <section className="panel">
            {application ? <><div className="status-pill">{application.status === 'approved' ? 'Aprovada' : application.status === 'rejected' ? 'Não aprovada' : 'Em análise'}</div><h2>{application.store_name}</h2><p className="muted">{application.status === 'pending' ? 'Sua solicitação foi recebida e aguarda análise.' : application.status === 'approved' ? 'Sua loja foi aprovada.' : 'Você pode entrar em contato com o suporte para saber mais.'}</p>{application.status === 'approved' && <><h2 className="seller-form-title">Publicar produto</h2><form className="form-stack" onSubmit={publishProduct}><label>Nome do produto<input value={productName} onChange={e => setProductName(e.target.value)} required /></label><label>Preço (R$)<input type="number" min="0.01" step="0.01" value={productPrice} onChange={e => setProductPrice(e.target.value)} required /></label><label>Categoria<input value={productCategory} onChange={e => setProductCategory(e.target.value)} /></label><label>Quantidade disponível<input type="number" min="0" value={productStock} onChange={e => setProductStock(e.target.value)} /></label><label>Descrição<textarea value={productDescription} onChange={e => setProductDescription(e.target.value)} /></label><button className="primary-btn" disabled={busy}>{busy ? 'Publicando...' : 'Publicar na loja'}</button></form></>}</> :
              <><h2>Solicite sua loja</h2><p className="muted">Preencha os dados para enviar sua solicitação à equipe.</p>
                <form className="form-stack" onSubmit={submitSeller}>
                  <label>Nome da loja<input value={storeName} onChange={e => setStoreName(e.target.value)} minLength={2} maxLength={80} required /></label>
                  <label>Sobre sua loja<textarea value={storeDescription} onChange={e => setStoreDescription(e.target.value)} maxLength={1000} placeholder="Conte um pouco sobre seus produtos." /></label>
                  <label>E-mail para contato<input type="email" value={contactEmail} onChange={e => setContactEmail(e.target.value)} placeholder={session.user.email} /></label>
                  <button className="primary-btn" disabled={busy}>{busy ? 'Enviando...' : 'Enviar solicitação'}</button>
                </form>
              </>}
            {message && <p className="notice">{message}</p>}
          </section>
        </>}
        {page === 'admin' && isAdmin && <AdminPanel />}
        {page === 'account' && <>
          <span className="eyebrow">SUA CONTA</span><h1 className="page-title">Meu perfil</h1>
          <section className="panel account-panel"><div className="avatar">{session.user.email?.slice(0, 1).toUpperCase()}</div><h2>{session.user.user_metadata?.display_name || 'Olá!'}</h2><p className="muted">{session.user.email}</p><div className="account-row"><span>Área de vendedor</span><strong>{application ? application.status === 'approved' ? 'Aprovada' : 'Em análise' : 'Ainda não solicitada'}</strong></div><button className="outline-btn" onClick={() => setPage('seller')}>Acessar área de vendedor</button><button className="danger-btn" onClick={logout}>Sair da conta</button></section>
        </>}
      </main>
      <nav className={isAdmin ? 'bottom-nav admin-nav' : 'bottom-nav'}>
        <NavButton active={page === 'home'} label="Início" icon="⌂" onClick={() => setPage('home')} />
        <NavButton active={page === 'shop'} label="Loja" icon="▦" onClick={() => setPage('shop')} />
        <NavButton active={page === 'cart'} label={cart.length ? `Carrinho · ${cart.length}` : 'Carrinho'} icon="🛒" onClick={() => setPage('cart')} />
        <NavButton active={page === 'seller'} label="Vender" icon="＋" onClick={() => setPage('seller')} />
        <NavButton active={page === 'account'} label="Conta" icon="◯" onClick={() => setPage('account')} />
        {isAdmin && <NavButton active={page === 'admin'} label="Admin" icon="⚙" onClick={() => setPage('admin')} />}
      </nav>
    </div>
  )
}


type AdminApplication = { id: string; user_id: string; store_name: string; description: string; contact_email: string; status: 'pending' | 'approved' | 'rejected'; created_at: string }
type AdminProduct = { id: number; name: string; price: number; active: boolean; stock: number; seller_id: string }

function AdminPanel() {
  const [applications, setApplications] = useState<AdminApplication[]>([])
  const [adminProducts, setAdminProducts] = useState<AdminProduct[]>([])
  const [userCount, setUserCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function refresh() {
    setLoading(true)
    setError('')
    const [apps, items, people] = await Promise.all([
      supabase.from('seller_applications').select('id,user_id,store_name,description,contact_email,status,created_at').order('created_at', { ascending: false }),
      supabase.from('products').select('id,name,price,active,stock,seller_id').order('created_at', { ascending: false }),
      supabase.from('profiles').select('user_id,role')
    ])
    const failure = apps.error || items.error || people.error
    if (failure) setError(failure.message)
    else {
      setApplications((apps.data ?? []) as AdminApplication[])
      setAdminProducts((items.data ?? []) as AdminProduct[])
      setUserCount(people.data?.length ?? 0)
    }
    setLoading(false)
  }

  useEffect(() => { void refresh() }, [])

  async function review(app: AdminApplication, status: 'approved' | 'rejected') {
    setNotice('')
    const { error: updateError } = await supabase.from('seller_applications').update({
      status, reviewed_by: (await supabase.auth.getUser()).data.user?.id, reviewed_at: new Date().toISOString()
    }).eq('id', app.id)
    if (updateError) setError(updateError.message)
    else { setNotice(status === 'approved' ? 'Vendedor aprovado.' : 'Solicitação recusada.'); await refresh() }
  }

  async function toggleProduct(product: AdminProduct) {
    const { error: updateError } = await supabase.from('products').update({ active: !product.active }).eq('id', product.id)
    if (updateError) setError(updateError.message)
    else await refresh()
  }

  const pending = applications.filter(item => item.status === 'pending').length
  const activeProducts = adminProducts.filter(item => item.active).length

  return <section className="admin-panel">
    <span className="eyebrow">CONTROLE DA PLATAFORMA</span>
    <h1 className="page-title">Painel administrativo</h1>
    <p className="muted">Gerencie solicitações de vendedores e produtos da ILGDPRINT.</p>
    <div className="admin-stats">
      <article><span>Usuários</span><strong>{userCount}</strong></article>
      <article><span>Vendedores pendentes</span><strong>{pending}</strong></article>
      <article><span>Produtos ativos</span><strong>{activeProducts}</strong></article>
    </div>
    {notice && <p className="notice">{notice}</p>}
    {error && <p className="notice admin-error">{error}</p>}
    <div className="admin-section-head"><h2>Solicitações de vendedores</h2><button className="outline-btn admin-refresh" onClick={() => void refresh()}>Atualizar</button></div>
    {loading ? <p className="muted">Carregando painel...</p> : applications.length === 0 ? <div className="empty-state"><h3>Nenhuma solicitação</h3><p>Novas solicitações aparecerão aqui.</p></div> :
      <div className="admin-list">{applications.map(app => <article className="admin-item" key={app.id}>
        <div className="admin-item-top"><div><h3>{app.store_name}</h3><p>{app.contact_email || 'Sem e-mail de contato'}</p></div><span className={'admin-status ' + app.status}>{app.status === 'pending' ? 'Pendente' : app.status === 'approved' ? 'Aprovada' : 'Recusada'}</span></div>
        {app.description && <p className="admin-description">{app.description}</p>}
        {app.status === 'pending' && <div className="admin-actions"><button className="primary-btn" onClick={() => void review(app, 'approved')}>Aprovar vendedor</button><button className="outline-btn" onClick={() => void review(app, 'rejected')}>Recusar</button></div>}
      </article>)}</div>}
    <div className="admin-section-head"><h2>Produtos cadastrados</h2></div>
    {!loading && adminProducts.length === 0 ? <div className="empty-state"><h3>Nenhum produto cadastrado</h3></div> :
      <div className="admin-list">{adminProducts.map(product => <article className="admin-item admin-product" key={product.id}>
        <div><h3>{product.name}</h3><p>{money(Number(product.price))} · Estoque: {product.stock}</p></div>
        <button className={product.active ? 'outline-btn' : 'primary-btn'} onClick={() => void toggleProduct(product)}>{product.active ? 'Ocultar da loja' : 'Ativar na loja'}</button>
      </article>)}</div>}
  </section>
}

function ProductGrid({ products, onAdd }: { products: Product[]; onAdd: (product: Product) => void }) {
  if (!products.length) return <div className="empty-state"><span>▧</span><h3>A vitrine está começando</h3><p>Quando houver produtos ativos, eles aparecerão aqui.</p></div>
  return <div className="product-grid">{products.map(product => <article className="product-card" key={product.id}><div className="product-art">{product.emoji || '🛍️'}</div><div className="product-info"><span className="category">{product.category || 'Geral'}</span><h3>{product.name}</h3><p>{product.description || 'Confira este produto na ILGDPRINT.'}</p><strong>{money(Number(product.price))}</strong>{product.city && <small>{product.city}</small>}<button className="add-cart-btn" disabled={product.stock < 1} onClick={() => onAdd(product)}>{product.stock > 0 ? 'Adicionar ao carrinho' : 'Sem estoque'}</button></div></article>)}</div>
}

function NavButton({ active, label, icon, onClick }: { active: boolean; label: string; icon: string; onClick: () => void }) {
  return <button className={active ? 'nav-item active' : 'nav-item'} onClick={onClick}><span>{icon}</span>{label}</button>
}
