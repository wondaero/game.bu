const $ = (id) => document.getElementById(id)
const projects = [
  ['빵집', 30, 15, 100, 45, '소확행 · 철밥통 · 번개'],
  ['아파트', 60, 25, 95, 100, '고소득 · 철밥통 · 단타'],
  ['돼지은행', 90, 35, 90, 165, '고소득 · 행운아 · 단타'],
  ['벚꽃호텔', 120, 45, 80, 260, '대박 · 행운아 · 존버'],
  ['골드타워', 180, 60, 65, 510, '대박 · 무난함 · 존버'],
]
const initial = () => ({
  cash: 150,
  tickets: 3,
  lots: [4, 1, 2, 5, null, 0, null, null, null],
  wins: 0,
})
const key = 'pocket-city-1'
let state = initial(),
  selected = 4,
  choice = 0,
  toastTimer
try {
  state = JSON.parse(localStorage.getItem(key)) || initial()
} catch {
  notify('저장 기록을 불러오지 못했어요')
}
function notify(text) {
  $('toast').textContent = text
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => ($('toast').textContent = ''), 2400)
}
function save() {
  try {
    localStorage.setItem(key, JSON.stringify(state))
  } catch {
    notify('저장 불가 · 현재 화면에서만 플레이')
  }
}
const money = (n) => n.toLocaleString('ko-KR') + '원'
const sprite = (i) =>
  '<span class="sprite" style="background-position:' +
  (i % 3) * 50 +
  '% ' +
  Math.floor(i / 3) * 50 +
  '%"></span>'
const positions = [
  [0, -2],
  [-1, -1],
  [1, -1],
  [-2, 0],
  [0, 0],
  [2, 0],
  [-1, 1],
  [1, 1],
  [0, 2],
]
const tiles = positions.map(([x, y], i) => {
  const tile = document.createElement('button')
  tile.className = 'lot'
  tile.style.left = 300 + x * 100 + 'px'
  tile.style.top = 350 + y * 50 + 'px'
  tile.onclick = () => {
    if (moved) return
    selected = i
    render()
  }
  $('lots').append(tile)
  return tile
})
const isSite = (x) => x !== null && typeof x === 'object'
const remaining = (x) =>
  Math.max(0, projects[x.type][2] - x.elapsed - x.manual - x.coupon)
const owned = () =>
  new Set(state.lots.filter((x) => typeof x === 'number' && x < 5)).size
function panel() {
  const x = state.lots[selected]
  if (x === null) {
    const [name, cost, seconds, chance, pay] = projects[choice]
    return (
      '<div class="line"><h2>무엇을 지을까요?</h2><span>건물 도감 ' +
      owned() +
      '/5</span></div>' +
      '<div class="pick">' +
      projects
        .map(
          ([label], i) =>
            '<button data-pick="' +
            i +
            '" class="' +
            (i === choice ? 'chosen' : '') +
            '">' +
            sprite(i) +
            label +
            '</button>',
        )
        .join('') +
      '</div>' +
      '<div class="line"><span>' +
      seconds +
      '초 · 성공률 ' +
      chance +
      '%</span><span>성공 시 ' +
      money(pay) +
      ' 수령</span></div>' +
      '<button class="primary" data-act="build" ' +
      (state.cash < cost ? 'disabled' : '') +
      '>' +
      (state.cash < cost ? '현금 부족' : name + ' 건설 · ' + money(cost)) +
      '</button>'
    )
  }
  if (!isSite(x)) {
    const park = x === 5
    return (
      '<div class="line"><h2>' +
      (park ? '벚꽃 공원' : projects[x][0]) +
      '</h2>건물 도감 ' +
      owned() +
      '/5</div><p>' +
      (park ? '도시의 휴식 공간이에요.' : projects[x][5]) +
      '<br>' +
      (owned() === 5
        ? '축하해요! 다섯 종류의 건물을 모두 모았어요.'
        : '빈 땅에서 새 건물을 지어 다섯 종류를 모아보세요.') +
      '</p><button class="primary" data-act="clear">' +
      (park ? '빈 땅 찾기' : '철거하고 다시 짓기') +
      '</button>'
    )
  }
  const [name, cost, seconds, chance, pay, tags] = projects[x.type]
  const left = remaining(x)
  if (!left)
    return (
      '<h2>' +
      name +
      (x.success ? ' 완공!' : ' 공사 실패') +
      '</h2><p>' +
      (x.success
        ? '수익 +' + money(pay - cost) + ' · 정산해도 건물은 남아요.'
        : '원금의 70%를 돌려받고 땅이 비워집니다.') +
      '</p><button class="primary" data-act="collect">' +
      money(x.success ? pay : Math.round(cost * 0.7)) +
      ' 받기</button>'
    )
  const pct = Math.floor(100 * (1 - left / seconds))
  return (
    '<div class="line"><h2>' +
    name +
    ' 건설 중</h2>' +
    Math.ceil(left) +
    '초 남음 · ' +
    pct +
    '%</div><progress max="100" value="' +
    pct +
    '"></progress><p>' +
    tags +
    '<br>성공률 ' +
    chance +
    '% · 성공 시 ' +
    money(pay) +
    ' 수령</p><div class="actions"><button class="primary" data-act="speed" ' +
    (x.manual >= seconds * 0.5 ? 'disabled' : '') +
    '>' +
    (x.manual >= seconds * 0.5 ? '가속 완료' : '⚡ 시간 조작') +
    '</button><button data-act="ticket" ' +
    (!state.tickets || x.coupon ? 'disabled' : '') +
    '>' +
    (x.coupon ? '쿠폰 적용됨' : '🎟 쿠폰 −30%') +
    '</button></div>'
  )
}
function render(force = false) {
  $('cash').textContent = '🪙 ' + money(state.cash)
  $('tickets').textContent = '🎟 ' + state.tickets
  state.lots.forEach((x, i) => {
    const tile = tiles[i]
    tile.classList.toggle('sel', i === selected)
    const site = isSite(x)
    const left = site ? remaining(x) : 0
    const ratio = site ? left / projects[x.type][2] : 0
    const art = site
      ? ratio > 0.7
        ? 6
        : ratio > 0.3
          ? 7
          : left || !x.success
            ? 8
            : x.type
      : x
    const label =
      x === null
        ? '빈 땅'
        : x === 5
          ? '벚꽃 공원'
          : projects[site ? x.type : x][0]
    tile.setAttribute('aria-label', label + ' ' + (i + 1))
    const html =
      x === null
        ? '<span class="land"></span>'
        : sprite(art) +
          (site
            ? left
              ? '<i>◷ ' + Math.ceil(left) + '초</i>'
              : '<i class="ready">정산</i>'
            : '')
    if (tile.dataset.html !== html) {
      tile.innerHTML = html
      tile.dataset.html = html
    }
  })
  const html = panel()
  const box = $('panel')
  if (box.dataset.html !== html) {
    if (box.matches(':active') && !force) return
    box.innerHTML = html
    box.dataset.html = html
  }
}
$('panel').onclick = (e) => {
  const b = e.target.closest('button')
  if (!b) return
  const x = state.lots[selected]
  if (b.dataset.pick !== undefined) choice = Number(b.dataset.pick)
  const [type, cost, , chance] = projects[choice]
  switch (b.dataset.act) {
    case 'build':
      if (x !== null || state.cash < cost) return
      state.cash -= cost
      state.lots[selected] = {
        type: choice,
        manual: 0,
        coupon: 0,
        elapsed: 0,
        success: Math.random() * 100 < chance,
      }
      notify(type + ' 착공!')
      break
    case 'ticket':
      if (!isSite(x) || !remaining(x) || !state.tickets || x.coupon) return
      x.coupon = projects[x.type][2] * 0.3
      state.tickets--
      notify('쿠폰 사용 · 공사 시간 30% 단축')
      break
    case 'speed':
      if (!isSite(x) || !remaining(x)) return
      x.manual = Math.min(x.manual + 3, projects[x.type][2] * 0.5)
      break
    case 'collect': {
      if (!isSite(x) || remaining(x)) return
      const p = projects[x.type]
      const paid = x.success ? p[4] : Math.round(p[1] * 0.7)
      state.cash += paid
      state.lots[selected] = x.success ? x.type : null
      if (x.success && ++state.wins % 2 === 0) {
        state.tickets++
        notify('완공 보너스 · 쿠폰 +1')
      } else notify('+' + money(paid))
      if (state.cash < 30 && !state.lots.some(isSite)) {
        state.cash = 30
        notify('재도전 지원금으로 30원 복구')
      }
      break
    }
    case 'clear':
      if (x === 5) {
        const empty = state.lots.indexOf(null)
        if (empty < 0) return notify('건물을 철거하면 빈 땅이 생겨요')
        selected = empty
      } else if (confirm('건물을 철거할까요? 추가 수익은 없습니다.'))
        state.lots[selected] = null
  }
  save()
  render(true)
}
let last = performance.now()
function tick() {
  const now = performance.now()
  if (!document.hidden)
    for (const x of state.lots) {
      if (isSite(x) && remaining(x) > 0) {
        x.elapsed += (now - last) / 1000
        if (!remaining(x)) notify(projects[x.type][0] + ' 정산 가능!')
      }
    }
  last = now
  render()
}
setInterval(() => {
  if (!document.hidden) tick()
}, 250)
setInterval(() => {
  if (!document.hidden && state.lots.some(isSite)) save()
}, 2000)
document.addEventListener('visibilitychange', () => {
  last = performance.now()
  save()
})
window.addEventListener('pagehide', save)
$('night').onclick = () => {
  $('night').textContent = document.body.classList.toggle('dark') ? '☀' : '☾'
}
const dialog = document.querySelector('dialog')
$('help').onclick = () => dialog.showModal()
$('ok').onclick = () => dialog.close()
$('reset').onclick = () => {
  if (!confirm('도시 체험판만 초기화할까요?')) return
  state = initial()
  selected = 4
  choice = 0
  save()
  render(true)
  dialog.close()
}
let zoom = 1,
  dx = 0,
  dy = 0,
  moved = false,
  gesture
const scene = $('scene')
function position() {
  const w = scene.clientWidth,
    h = scene.clientHeight
  const scale = Math.min(w / 605, h / 480) * zoom
  const clamp = (v, n) => Math.min(n, Math.max(-n, v))
  dx = clamp(dx, Math.max(0, 300 * scale - w / 2 + 30))
  dy = clamp(dy, Math.max(0, 240 * scale - h / 2 + 60))
  $('world').style.transform =
    'translate(-50%,-50%) translate(' +
    dx +
    'px,' +
    dy +
    'px) scale(' +
    scale +
    ')'
}
$('plus').onclick = () => {
  zoom = Math.min(2, zoom + 0.25)
  position()
}
$('minus').onclick = () => {
  zoom = Math.max(0.75, zoom - 0.25)
  position()
}
const pointers = new Map()
function measure() {
  const [a, b = a] = pointers.values()
  return {
    x: (a.clientX + b.clientX) / 2,
    y: (a.clientY + b.clientY) / 2,
    distance: Math.max(
      1,
      Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
    ),
  }
}
function beginGesture() {
  const rect = $('world').getBoundingClientRect()
  gesture = {
    ...measure(),
    zoom,
    dx,
    dy,
    cx: rect.left + rect.width / 2,
    cy: rect.top + rect.height / 2,
  }
}
scene.onpointerdown = (e) => {
  if (e.button !== 0 || pointers.size >= 2) return
  pointers.set(e.pointerId, e)
  moved = pointers.size === 2
  if (moved) {
    for (const id of pointers.keys()) scene.setPointerCapture(id)
  } else e.target.setPointerCapture(e.pointerId)
  beginGesture()
}
scene.onpointermove = (e) => {
  if (!pointers.has(e.pointerId)) return
  pointers.set(e.pointerId, e)
  const point = measure()
  const x = point.x - gesture.x,
    y = point.y - gesture.y
  if (!moved && Math.hypot(x, y) <= 6) return
  moved = true
  scene.setPointerCapture(e.pointerId)
  // Keep the map point under the midpoint of the fingers.
  zoom = Math.max(
    0.75,
    Math.min(2, (gesture.zoom * point.distance) / gesture.distance),
  )
  const offset = 1 - zoom / gesture.zoom
  dx = gesture.dx + x + (gesture.x - gesture.cx) * offset
  dy = gesture.dy + y + (gesture.y - gesture.cy) * offset
  position()
}
scene.onpointerup = scene.onpointercancel = (e) => {
  if (pointers.delete(e.pointerId) && pointers.size) beginGesture()
}
window.addEventListener('resize', position)
position()
render()
