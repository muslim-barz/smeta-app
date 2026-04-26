import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'

export default function DashboardPage() {
  const [userEmail, setUserEmail] = useState('')
  const [estimates, setEstimates] = useState([])
  const [search, setSearch] = useState('')
  const navigate = useNavigate()

  useEffect(() => {
    init()
  }, [])

  async function init() {
    await checkUser()
    await loadEstimates()
  }

  async function checkUser() {
    const { data, error } = await supabase.auth.getUser()

    if (error || !data.user) {
      navigate('/')
      return
    }

    setUserEmail(data.user.email || '')
  }

  async function loadEstimates() {
    const { data, error } = await supabase
      .from('estimates')
      .select('*')
      .order('created_at', { ascending: false })

    if (error) {
      alert(error.message)
      return
    }

    setEstimates(data || [])
  }

  async function createEstimate() {
    const { data: userData, error: userError } = await supabase.auth.getUser()

    if (userError || !userData.user) {
      alert('Пользователь не найден')
      return
    }

    const { data, error } = await supabase
      .from('estimates')
      .insert([
        {
          title: 'Новая смета',
          user_id: userData.user.id,
          status: 'Черновик',
        },
      ])
      .select()
      .single()

    if (error) {
      alert(error.message)
      return
    }

    navigate(`/estimate/${data.id}`)
  }

  async function deleteEstimate(estimateId) {
    const confirmed = window.confirm('Удалить эту смету?')
    if (!confirmed) return

    const { error } = await supabase
      .from('estimates')
      .delete()
      .eq('id', estimateId)

    if (error) {
      alert(error.message)
      return
    }

    loadEstimates()
  }

  async function duplicateEstimate(estimateId) {
    const { data: userData, error: userError } = await supabase.auth.getUser()
    if (userError || !userData.user) {
      alert('Пользователь не найден')
      return
    }

    const { data: originalEstimate, error: estimateError } = await supabase
      .from('estimates')
      .select('*')
      .eq('id', estimateId)
      .single()

    if (estimateError) {
      alert(estimateError.message)
      return
    }

    const { data: originalItems, error: itemsError } = await supabase
      .from('estimate_items')
      .select('*')
      .eq('estimate_id', estimateId)
      .order('position_number', { ascending: true })

    if (itemsError) {
      alert(itemsError.message)
      return
    }

    const { data: newEstimate, error: newEstimateError } = await supabase
      .from('estimates')
      .insert([
        {
          title: `${originalEstimate.title} (копия)`,
          user_id: userData.user.id,
          customer_name: originalEstimate.customer_name,
          notes: originalEstimate.notes,
          status: originalEstimate.status || 'Черновик',
        },
      ])
      .select()
      .single()

    if (newEstimateError) {
      alert(newEstimateError.message)
      return
    }

    if (originalItems && originalItems.length > 0) {
      const newItems = originalItems.map((item) => ({
        estimate_id: newEstimate.id,
        position_number: item.position_number,
        name: item.name,
        qty: item.qty,
        price: item.price,
        amount: item.amount,
      }))

      const { error: insertItemsError } = await supabase
        .from('estimate_items')
        .insert(newItems)

      if (insertItemsError) {
        alert(insertItemsError.message)
        return
      }
    }

    loadEstimates()
  }

  async function handleLogout() {
    await supabase.auth.signOut()
    navigate('/')
  }

  const filteredEstimates = estimates.filter((estimate) =>
    (estimate.title || '').toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div className="dashboard-page">
      <div className="dashboard-container">
        <div className="dashboard-top">
          <div>
            <h1>Личный кабинет</h1>
            <p>
              Вы вошли как: <strong>{userEmail}</strong>
            </p>
          </div>

          <div className="dashboard-actions">
            <button onClick={createEstimate}>Создать смету</button>
            <button className="secondary-btn" onClick={handleLogout}>
              Выйти
            </button>
          </div>
        </div>

        <div style={{ margin: '20px 0' }}>
          <input
            type="text"
            placeholder="Поиск по сметам"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{
              width: '100%',
              padding: '12px',
              border: '1px solid #ccc',
              borderRadius: '8px',
              boxSizing: 'border-box',
            }}
          />
        </div>

        <h2>Мои сметы</h2>

        {filteredEstimates.length === 0 ? (
          <p>Смет пока нет.</p>
        ) : (
          <div className="estimate-list">
            {filteredEstimates.map((estimate) => (
              <div className="estimate-card" key={estimate.id}>
                <div>
                  <strong>{estimate.title}</strong>
                  <p>{new Date(estimate.created_at).toLocaleString()}</p>
                  <p style={{ marginTop: '6px', fontSize: '14px', color: '#2563eb' }}>
                    Статус: {estimate.status}
                  </p>
                </div>

                <div className="estimate-card-actions">
                  <button onClick={() => navigate(`/estimate/${estimate.id}`)}>
                    Открыть
                  </button>
                  <button
                    className="secondary-btn"
                    onClick={() => duplicateEstimate(estimate.id)}
                  >
                    Дублировать
                  </button>
                  <button
                    className="delete-btn"
                    onClick={() => deleteEstimate(estimate.id)}
                  >
                    Удалить
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}