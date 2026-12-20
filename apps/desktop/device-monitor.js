const byId = id => document.getElementById(id)
const labels = {
  IDLE: 'Đang nghỉ', PREPARING: 'Đang chuẩn bị', HEATING: 'Đang làm nóng',
  CALIBRATING: 'Đang cân chỉnh', PRINTING: 'Đang in', PAUSED: 'Tạm dừng',
  COMPLETED: 'Hoàn thành', CANCELLED: 'Đã hủy', FAILED: 'Đang gặp lỗi',
  MAINTENANCE: 'Bảo trì', OFFLINE: 'Mất kết nối', UNKNOWN: 'Chưa rõ trạng thái'
}
const number = (value, unit) => Number.isFinite(value) ? value + unit : '—'
const duration = seconds => {
  if (!Number.isFinite(seconds)) return '—'
  const minutes = Math.ceil(seconds / 60)
  const hours = Math.floor(minutes / 60)
  return (hours ? hours + ' giờ ' : '') + minutes % 60 + ' phút'
}
let imageUrl

function display(data) {
  if (data.name) byId('name').textContent = data.name
  byId('state').textContent = labels[data.state] || labels.UNKNOWN
  byId('state').dataset.state = data.state
  byId('job').textContent = data.job || '—'
  byId('progress').value = data.percent ?? 0
  const fields = [
    ['Tiến độ', number(data.percent, '%')], ['Còn lại', duration(data.remaining)],
    ['Nhiệt độ bàn', number(data.bed, ' °C')], ['Nhiệt độ buồng', number(data.chamber, ' °C')],
    ...(data.nozzle || []).map((value, index) => ['Đầu in T' + index, number(value, ' °C')])
  ]
  byId('readings').replaceChildren(...fields.flatMap(([label, value]) => {
    const term = document.createElement('dt')
    const reading = document.createElement('dd')
    term.textContent = label
    reading.textContent = value
    return [term, reading]
  }))
}

async function updateStatus() {
  try {
    if (!document.hidden) display(await (await fetch('status', {signal: AbortSignal.timeout(5500)})).json())
  } catch { display({state: 'OFFLINE'}) }
  setTimeout(updateStatus, 3500)
}

async function updateCamera() {
  if (!document.hidden) {
    const image = byId('camera')
    const message = byId('camera-status')
    try {
      const frame = await fetch('camera', {signal: AbortSignal.timeout(3000)})
      if (frame.status !== 200) throw Error('No fresh frame')
      const next = URL.createObjectURL(await frame.blob())
      image.src = next
      image.hidden = false
      message.hidden = true
      if (imageUrl) URL.revokeObjectURL(imageUrl)
      imageUrl = next
    } catch {
      image.hidden = true
      message.hidden = false
      message.textContent = 'Chưa nhận được hình ảnh. Đang thử kết nối lại…'
    }
  }
  setTimeout(updateCamera, 750)
}

void updateStatus()
void updateCamera()
