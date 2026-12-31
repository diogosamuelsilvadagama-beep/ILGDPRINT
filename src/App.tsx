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
}

type SellerApplication = {
  status: 'pending' | 'approved' | 'rejected'
  store_name: string
}

type Page = 'home' | 'shop' | 'seller' | 'account'

const money = (value: number) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [checkingSession, setCheckingSession] = useState(true)
  const [page, setPage] = useState<Page>('home')
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [products, setProducts] = useState<Product[]>([])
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
        .select('id,name,description,category,emoji,price,stock,city')
        .eq('active', true).order('created_at', { ascending: false })
      setProducts((data ?? []) as Product[])
    }
    void loadProducts()
  }, [])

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
        .select('id,name,description,category,emoji,price,stock,city')
        .eq('active', true).order('created_at', { ascending: false })
      setProducts((data ?? []) as Product[])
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
          <ProductGrid products={products.slice(0, 4)} />
          <section className="seller-banner"><div><span className="eyebrow">VENDA NA ILGDPRINT</span><h2>Tenha sua própria vitrine.</h2><p>Solicite seu espaço de vendedor.</p></div><button className="primary-btn compact" onClick={() => setPage('seller')}>Quero vender</button></section>
        </>}
        {page === 'shop' && <>
          <span className="eyebrow">DESCUBRA</span><h1 className="page-title">Nossa loja</h1><p className="muted">Produtos disponíveis na ILGDPRINT.</p>
          <ProductGrid products={products} />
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
        {page === 'account' && <>
          <span className="eyebrow">SUA CONTA</span><h1 className="page-title">Meu perfil</h1>
          <section className="panel account-panel"><div className="avatar">{session.user.email?.slice(0, 1).toUpperCase()}</div><h2>{session.user.user_metadata?.display_name || 'Olá!'}</h2><p className="muted">{session.user.email}</p><div className="account-row"><span>Área de vendedor</span><strong>{application ? application.status === 'approved' ? 'Aprovada' : 'Em análise' : 'Ainda não solicitada'}</strong></div><button className="outline-btn" onClick={() => setPage('seller')}>Acessar área de vendedor</button><button className="danger-btn" onClick={logout}>Sair da conta</button></section>
        </>}
      </main>
      <nav className="bottom-nav">
        <NavButton active={page === 'home'} label="Início" icon="⌂" onClick={() => setPage('home')} />
        <NavButton active={page === 'shop'} label="Loja" icon="▦" onClick={() => setPage('shop')} />
        <NavButton active={page === 'seller'} label="Vender" icon="＋" onClick={() => setPage('seller')} />
        <NavButton active={page === 'account'} label="Conta" icon="◯" onClick={() => setPage('account')} />
      </nav>
    </div>
  )
}

function ProductGrid({ products }: { products: Product[] }) {
  if (!products.length) return <div className="empty-state"><span>▧</span><h3>A vitrine está começando</h3><p>Quando houver produtos ativos, eles aparecerão aqui.</p></div>
  return <div className="product-grid">{products.map(product => <article className="product-card" key={product.id}><div className="product-art">{product.emoji || '🛍️'}</div><div className="product-info"><span className="category">{product.category || 'Geral'}</span><h3>{product.name}</h3><p>{product.description || 'Confira este produto na ILGDPRINT.'}</p><strong>{money(Number(product.price))}</strong>{product.city && <small>{product.city}</small>}</div></article>)}</div>
}

function NavButton({ active, label, icon, onClick }: { active: boolean; label: string; icon: string; onClick: () => void }) {
  return <button className={active ? 'nav-item active' : 'nav-item'} onClick={onClick}><span>{icon}</span>{label}</button>
}
