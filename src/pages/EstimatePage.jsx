import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import * as XLSX from 'xlsx'
import html2canvas from 'html2canvas'
import jsPDF from 'jspdf'

function getToday() {
  return new Date().toISOString().slice(0, 10)
}

function formatDisplayDate(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString('ru-RU')
}

export default function EstimatePage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const pdfRef = useRef(null)

  const [title, setTitle] = useState('')
  const [estimateNumber, setEstimateNumber] = useState('')
  const [estimateDate, setEstimateDate] = useState(getToday())
  const [customerName, setCustomerName] = useState('')
  const [customerDetails, setCustomerDetails] = useState('')
  const [executorName, setExecutorName] = useState('')
  const [executorDetails, setExecutorDetails] = useState('')
  const [notes, setNotes] = useState('')
  const [status, setStatus] = useState('Черновик')
  const [rows, setRows] = useState([])
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false)
  const [publicLink, setPublicLink] = useState('')
  const [shareLoading, setShareLoading] = useState(false)

  useEffect(() => {
    loadEstimate()
    loadItems()
  }, [id])

  async function loadEstimate() {
    const { data, error } = await supabase
      .from('estimates')
      .select('*')
      .eq('id', id)
      .single()

    if (error) {
      alert(error.message)
      navigate('/dashboard')
      return
    }

    setTitle(data.title || '')
    setEstimateNumber(data.estimate_number || '')
    setEstimateDate(data.estimate_date || getToday())
    setCustomerName(data.customer_name || '')
    setCustomerDetails(data.customer_details || '')
    setExecutorName(data.executor_name || '')
    setExecutorDetails(data.executor_details || '')
    setNotes(data.notes || '')
    setStatus(data.status || 'Черновик')
  }

  async function loadItems() {
    const { data, error } = await supabase
      .from('estimate_items')
      .select('*')
      .eq('estimate_id', id)
      .order('position_number', { ascending: true })

    if (error) {
      alert(error.message)
      return
    }

    setRows(data || [])
  }

  async function saveEstimateHeader() {
    const { error } = await supabase
      .from('estimates')
      .update({
        title,
        estimate_number: estimateNumber,
        estimate_date: estimateDate,
        customer_name: customerName,
        customer_details: customerDetails,
        executor_name: executorName,
        executor_details: executorDetails,
        notes,
        status,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)

    if (error) {
      alert(error.message)
    }
  }

  async function addRow() {
    const nextNumber = rows.length + 1

    const { error } = await supabase.from('estimate_items').insert([
      {
        estimate_id: id,
        position_number: nextNumber,
        name: '',
        qty: 1,
        price: 0,
        amount: 0,
      },
    ])

    if (error) {
      alert(error.message)
      return
    }

    loadItems()
  }

  function updateRowLocal(rowId, field, value) {
    setRows((prevRows) =>
      prevRows.map((row) => {
        if (row.id !== rowId) return row

        const updatedRow = {
          ...row,
          [field]: field === 'name' ? value : Number(value),
        }

        const qty = Number(updatedRow.qty || 0)
        const price = Number(updatedRow.price || 0)

        return {
          ...updatedRow,
          amount: qty * price,
        }
      })
    )
  }

  async function saveRow(rowId) {
    const row = rows.find((item) => item.id === rowId)
    if (!row) return

    const { error } = await supabase
      .from('estimate_items')
      .update({
        name: row.name,
        qty: row.qty,
        price: row.price,
        amount: row.amount,
      })
      .eq('id', rowId)

    if (error) {
      alert(error.message)
    }
  }

  async function deleteRow(rowId) {
    const { error } = await supabase
      .from('estimate_items')
      .delete()
      .eq('id', rowId)

    if (error) {
      alert(error.message)
      return
    }

    loadItems()
  }

  function getEstimateLink() {
    return window.location.href
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(getEstimateLink())
      alert('Ссылка скопирована')
    } catch {
      alert('Не удалось скопировать ссылку')
    }
  }

  async function createPublicLink() {
    try {
      setShareLoading(true)
      setPublicLink('')

      const { data: existingLinks, error: existingError } = await supabase
        .from('share_links')
        .select('*')
        .eq('estimate_id', id)
        .eq('is_active', true)
        .eq('access_mode', 'view')
        .order('created_at', { ascending: false })
        .limit(1)

      if (existingError) {
        console.error('Ошибка получения ссылки:', existingError)
        alert(existingError.message)
        return
      }

      let token = existingLinks?.[0]?.token

      if (!token) {
        const { data, error } = await supabase
          .from('share_links')
          .insert([
            {
              estimate_id: id,
              access_mode: 'view',
              is_active: true,
            },
          ])
          .select()
          .single()

        if (error) {
          console.error('Ошибка создания ссылки:', error)
          alert(error.message)
          return
        }

        token = data.token
      }

      const link = `${window.location.origin}/share/${token}`
      setPublicLink(link)

      try {
        await navigator.clipboard.writeText(link)
        alert('Публичная ссылка скопирована')
      } catch {
        console.log('Ссылка:', link)
      }
    } catch (err) {
      console.error('Неожиданная ошибка:', err)
      alert('Не удалось создать публичную ссылку')
    } finally {
      setShareLoading(false)
    }
  }

  function shareToTelegram() {
    const text = `Смета: ${title || 'Без названия'}`
    const url = `https://t.me/share/url?url=${encodeURIComponent(
      getEstimateLink()
    )}&text=${encodeURIComponent(text)}`
    window.open(url, '_blank')
  }

  function shareByEmail() {
    const subject = `Смета: ${title || 'Без названия'}`
    const body = `Здравствуйте!\n\nНаправляю ссылку на смету:\n${getEstimateLink()}`
    window.location.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
  }

  const total = useMemo(() => {
    return rows.reduce((sum, row) => sum + Number(row.amount || 0), 0)
  }, [rows])

  function exportToExcel() {
    const headerRows = [
      ['Наименование сметы', title || 'Без названия'],
      ['Номер сметы', estimateNumber || ''],
      ['Дата', formatDisplayDate(estimateDate)],
      ['Статус', status || 'Черновик'],
      [],
      ['Заказчик', customerName || ''],
      ['Реквизиты заказчика', customerDetails || ''],
      [],
      ['Исполнитель', executorName || ''],
      ['Реквизиты исполнителя', executorDetails || ''],
      [],
      ['Примечание', notes || ''],
      [],
    ]

    const tableHeader = [['№', 'Наименование позиции', 'Кол-во', 'Стоимость', 'Сумма']]

    const bodyRows = rows.map((row, index) => [
      index + 1,
      row.name || '',
      Number(row.qty || 0),
      Number(row.price || 0),
      Number(row.amount || 0),
    ])

    const footerRows = [
      [],
      ['Итого', '', '', '', Number(total || 0)],
    ]

    const worksheetData = [...headerRows, ...tableHeader, ...bodyRows, ...footerRows]
    const worksheet = XLSX.utils.aoa_to_sheet(worksheetData)

    worksheet['!cols'] = [
      { wch: 8 },
      { wch: 45 },
      { wch: 12 },
      { wch: 14 },
      { wch: 14 },
    ]

    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Смета')

    XLSX.writeFile(workbook, `${title || 'smeta'}.xlsx`)
  }

  async function downloadPdf() {
    const element = pdfRef.current
    if (!element) return

    try {
      setIsDownloadingPdf(true)
      await new Promise((resolve) => setTimeout(resolve, 300))

      const canvas = await html2canvas(element, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff',
      })

      const imgData = canvas.toDataURL('image/png')
      const pdf = new jsPDF('p', 'mm', 'a4')

      const pdfWidth = pdf.internal.pageSize.getWidth()
      const pdfHeight = pdf.internal.pageSize.getHeight()

      const margin = 12
      const usableWidth = pdfWidth - margin * 2
      const usableHeight = pdfHeight - margin * 2

      const imgWidth = usableWidth
      const imgHeight = (canvas.height * imgWidth) / canvas.width

      let heightLeft = imgHeight
      let position = margin

      pdf.addImage(imgData, 'PNG', margin, position, imgWidth, imgHeight)
      heightLeft -= usableHeight

      while (heightLeft > 0) {
        position = margin - (imgHeight - heightLeft)
        pdf.addPage()
        pdf.addImage(imgData, 'PNG', margin, position, imgWidth, imgHeight)
        heightLeft -= usableHeight
      }

      pdf.save(`${title || 'smeta'}.pdf`)
    } finally {
      setIsDownloadingPdf(false)
    }
  }

  return (
    <div className="estimate-page">
      <div className="estimate-container">
        <div className="top-actions">
          <button onClick={() => navigate('/dashboard')}>Назад</button>
          <button onClick={() => window.print()}>Печать / PDF</button>
          <button onClick={downloadPdf}>Скачать PDF</button>
          <button onClick={exportToExcel}>Скачать Excel</button>
          <button onClick={copyLink}>Копировать ссылку</button>
          <button onClick={createPublicLink}>
            {shareLoading ? 'Создание...' : 'Публичная ссылка'}
          </button>
          <button className="secondary-btn" onClick={shareToTelegram}>
            Telegram
          </button>
          <button className="secondary-btn" onClick={shareByEmail}>
            Email
          </button>
        </div>

        {publicLink && (
          <div style={{ marginBottom: '16px' }}>
            <label style={{ display: 'block', marginBottom: '8px', fontWeight: 'bold' }}>
              Публичная ссылка
            </label>
            <input
              type="text"
              value={publicLink}
              readOnly
              style={{
                width: '100%',
                padding: '12px',
                border: '1px solid #ccc',
                borderRadius: '8px',
                boxSizing: 'border-box',
              }}
            />
          </div>
        )}

        <div ref={pdfRef} className={isDownloadingPdf ? 'pdf-only-view' : ''}>
          <div className="print-header">
            <div className="document-head-row">
              <div>
                <div className="document-label">Смета</div>
                <h1>{title || 'Без названия'}</h1>
              </div>

              <div className="document-head-meta">
                <p><strong>№:</strong> {estimateNumber || '—'}</p>
                <p><strong>Дата:</strong> {formatDisplayDate(estimateDate) || '—'}</p>
                <p><strong>Статус:</strong> {status}</p>
              </div>
            </div>

            <div className="document-parties">
              <div className="document-party-card">
                <h3>Заказчик</h3>
                <p><strong>{customerName || 'Не указан'}</strong></p>
                <p>{customerDetails || 'Реквизиты не указаны'}</p>
              </div>

              <div className="document-party-card">
                <h3>Исполнитель</h3>
                <p><strong>{executorName || 'Не указан'}</strong></p>
                <p>{executorDetails || 'Реквизиты не указаны'}</p>
              </div>
            </div>

            {notes && (
              <div className="document-note-box">
                <strong>Примечание:</strong> {notes}
              </div>
            )}
          </div>

          {!isDownloadingPdf && (
            <div className="estimate-form">
              <input
                type="text"
                placeholder="Наименование сметы"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onBlur={saveEstimateHeader}
              />

              <div className="form-grid-two">
                <input
                  type="text"
                  placeholder="Номер сметы"
                  value={estimateNumber}
                  onChange={(e) => setEstimateNumber(e.target.value)}
                  onBlur={saveEstimateHeader}
                />

                <input
                  type="date"
                  value={estimateDate}
                  onChange={(e) => setEstimateDate(e.target.value)}
                  onBlur={saveEstimateHeader}
                />
              </div>

              <input
                type="text"
                placeholder="Заказчик"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                onBlur={saveEstimateHeader}
              />

              <textarea
                placeholder="Реквизиты заказчика"
                value={customerDetails}
                onChange={(e) => setCustomerDetails(e.target.value)}
                onBlur={saveEstimateHeader}
                rows="3"
              />

              <input
                type="text"
                placeholder="Исполнитель"
                value={executorName}
                onChange={(e) => setExecutorName(e.target.value)}
                onBlur={saveEstimateHeader}
              />

              <textarea
                placeholder="Реквизиты исполнителя"
                value={executorDetails}
                onChange={(e) => setExecutorDetails(e.target.value)}
                onBlur={saveEstimateHeader}
                rows="3"
              />

              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                onBlur={saveEstimateHeader}
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '12px',
                  marginBottom: '12px',
                  border: '1px solid #ccc',
                  borderRadius: '8px',
                  fontSize: '15px',
                }}
              >
                <option value="Черновик">Черновик</option>
                <option value="Готово">Готово</option>
                <option value="Отправлено">Отправлено</option>
              </select>

              <textarea
                placeholder="Примечание"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                onBlur={saveEstimateHeader}
                rows="3"
              />
            </div>
          )}

          {!isDownloadingPdf && (
            <div className="toolbar">
              <button onClick={addRow}>Добавить позицию</button>
            </div>
          )}

          <table>
            <thead>
              <tr>
                <th>№</th>
                <th>Наименование позиции</th>
                <th>Кол-во</th>
                <th>Стоимость</th>
                <th>Сумма</th>
                {!isDownloadingPdf && <th>Удалить</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={row.id}>
                  <td>{index + 1}</td>
                  <td>
                    {isDownloadingPdf ? (
                      row.name
                    ) : (
                      <input
                        type="text"
                        value={row.name}
                        onChange={(e) => updateRowLocal(row.id, 'name', e.target.value)}
                        onBlur={() => saveRow(row.id)}
                      />
                    )}
                  </td>
                  <td>
                    {isDownloadingPdf ? (
                      row.qty
                    ) : (
                      <input
                        type="number"
                        value={row.qty}
                        onChange={(e) => updateRowLocal(row.id, 'qty', e.target.value)}
                        onBlur={() => saveRow(row.id)}
                      />
                    )}
                  </td>
                  <td>
                    {isDownloadingPdf ? (
                      row.price
                    ) : (
                      <input
                        type="number"
                        value={row.price}
                        onChange={(e) => updateRowLocal(row.id, 'price', e.target.value)}
                        onBlur={() => saveRow(row.id)}
                      />
                    )}
                  </td>
                  <td>{Number(row.amount || 0).toFixed(2)} ₽</td>
                  {!isDownloadingPdf && (
                    <td>
                      <button className="delete-btn" onClick={() => deleteRow(row.id)}>
                        Удалить
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>

          <div className="total">
            <strong>Итого: {total.toFixed(2)} ₽</strong>
          </div>
        </div>
      </div>
    </div>
  )
}