import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'

function formatDisplayDate(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString('ru-RU')
}

export default function PublicEstimatePage() {
  const { token } = useParams()

  const [estimate, setEstimate] = useState(null)
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)

  useEffect(() => {
    loadPublicEstimate()
  }, [token])

  async function loadPublicEstimate() {
    setLoading(true)
    setNotFound(false)

    const { data: estimateData, error: estimateError } = await supabase.rpc(
      'get_public_estimate_by_token',
      { token_input: token }
    )

    if (estimateError) {
      alert(estimateError.message)
      setLoading(false)
      return
    }

    if (!estimateData || estimateData.length === 0) {
      setNotFound(true)
      setLoading(false)
      return
    }

    setEstimate(estimateData[0])

    const { data: itemsData, error: itemsError } = await supabase.rpc(
      'get_public_estimate_items_by_token',
      { token_input: token }
    )

    if (itemsError) {
      alert(itemsError.message)
      setLoading(false)
      return
    }

    setRows(itemsData || [])
    setLoading(false)
  }

  const total = useMemo(() => {
    return rows.reduce((sum, row) => sum + Number(row.amount || 0), 0)
  }, [rows])

  if (loading) {
    return (
      <div className="dashboard-page">
        <div className="dashboard-container">
          <h1>Загрузка сметы...</h1>
        </div>
      </div>
    )
  }

  if (notFound || !estimate) {
    return (
      <div className="dashboard-page">
        <div className="dashboard-container">
          <h1>Смета не найдена</h1>
          <p>Ссылка недействительна, отключена или срок её действия истёк.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="estimate-page">
      <div className="estimate-container">
        <div className="print-header">
          <div className="document-head-row">
            <div>
              <div className="document-label">Смета</div>
              <h1>{estimate.title || 'Без названия'}</h1>
            </div>

            <div className="document-head-meta">
              <p><strong>№:</strong> {estimate.estimate_number || '—'}</p>
              <p><strong>Дата:</strong> {formatDisplayDate(estimate.estimate_date) || '—'}</p>
              <p><strong>Статус:</strong> {estimate.status || '—'}</p>
            </div>
          </div>

          <div className="document-parties">
            <div className="document-party-card">
              <h3>Заказчик</h3>
              <p><strong>{estimate.customer_name || 'Не указан'}</strong></p>
              <p>{estimate.customer_details || 'Реквизиты не указаны'}</p>
            </div>

            <div className="document-party-card">
              <h3>Исполнитель</h3>
              <p><strong>{estimate.executor_name || 'Не указан'}</strong></p>
              <p>{estimate.executor_details || 'Реквизиты не указаны'}</p>
            </div>
          </div>

          {estimate.notes && (
            <div className="document-note-box">
              <strong>Примечание:</strong> {estimate.notes}
            </div>
          )}
        </div>

        <table>
          <thead>
            <tr>
              <th>№</th>
              <th>Наименование позиции</th>
              <th>Кол-во</th>
              <th>Стоимость</th>
              <th>Сумма</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={row.id}>
                <td>{index + 1}</td>
                <td>{row.name}</td>
                <td>{row.qty}</td>
                <td>{row.price}</td>
                <td>{Number(row.amount || 0).toFixed(2)} ₽</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="total">
          <strong>Итого: {total.toFixed(2)} ₽</strong>
        </div>
      </div>
    </div>
  )
}