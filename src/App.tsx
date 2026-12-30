import { useState } from 'react'

type Product = {
  id: number
  name: string
  price: string
  description: string
}

export default function App() {
  const [products, setProducts] = useState<Product[]>([])
  const [name, setName] = useState('')
  const [price, setPrice] = useState('')
  const [description, setDescription] = useState('')

  function publishProduct() {
    if (!name.trim() || !price.trim()) return

    setProducts([
      ...products,
      {
        id: Date.now(),
        name,
        price,
        description,
      },
    ])

    setName('')
    setPrice('')
    setDescription('')
  }

  return (
    <main>
      <header>
        <h1>ILGDPRINT</h1>
        <p>Seu espaço para comprar e vender.</p>
      </header>

      <section className="form">
        <h2>Publicar produto</h2>

        <input
          placeholder="Nome do produto"
          value={name}
          onChange={e => setName(e.target.value)}
        />

        <input
          placeholder="Preço (R$)"
          value={price}
          onChange={e => setPrice(e.target.value)}
        />

        <textarea
          placeholder="Descrição do produto"
          value={description}
          onChange={e => setDescription(e.target.value)}
        />

        <button onClick={publishProduct}>Publicar produto</button>
      </section>

      <section>
        <h2>Produtos disponíveis</h2>

        {products.length === 0 ? (
          <p>Nenhum produto publicado ainda.</p>
        ) : (
          products.map(product => (
            <article className="product" key={product.id}>
              <h3>{product.name}</h3>
              <strong>R$ {product.price}</strong>
              <p>{product.description}</p>
            </article>
          ))
        )}
      </section>
    </main>
  )
}
