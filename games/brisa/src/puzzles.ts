import './puzzles.css'

const missions = [
  ['Reactor', 'Restableix el corrent', 'Gira els trams fins que el corrent travessi les nou peces, des de l’entrada fins a la sortida.'],
  ['Hidroponia', 'Reparteix l’aigua', 'Treu aigua amb − i afegeix-ne amb +. Porta cada dipòsit fins a la marca taronja.'],
  ['Comunicacions', 'Recupera el senyal', 'Ajusta els dos controls fins que les ones verda i taronja coincideixin.'],
  ['Pont de comandament', 'Traça la ruta', 'Toca punts veïns per arribar a l’estrella passant per les dues balises. Evita els asteroides.']
]

export function puzzle(index: number, success: () => void, cancel: () => void): void {
  if (document.querySelector('.bz-console')) return
  const [area, title, hint] = missions[index]
  const panel = document.createElement('section')
  panel.className = 'bz-console'
  panel.setAttribute('role', 'dialog')
  panel.setAttribute('aria-modal', 'true')
  panel.setAttribute('aria-label', title)
  panel.innerHTML = `<div class="bz-shell">
    <div class="bz-info">
      <div class="bz-id">0${index + 1} &nbsp; / &nbsp; ${area}</div>
      <h2>${title}</h2><p>${hint}</p>
    </div>
    <button class="bz-close" aria-label="Tanca">×</button>
    <div class="bz-work"></div>
    <div class="bz-state" role="status"></div>
  </div>`
  document.body.append(panel)
  const work = panel.querySelector<HTMLElement>('.bz-work')!
  const state = panel.querySelector<HTMLElement>('.bz-state')!
  const close = panel.querySelector<HTMLButtonElement>('.bz-close')!
  let completed = false
  function leave() {
    window.removeEventListener('keydown', onKey, true)
    panel.remove()
    if (completed) success()
    else cancel()
  }
  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape' && !completed) {
      e.stopPropagation()
      leave()
    }
    if (e.key === 'Tab') {
      const buttons = Array.from(panel.querySelectorAll<HTMLElement>('button:enabled,input'))
      const i = buttons.indexOf(document.activeElement as HTMLElement)
      e.preventDefault()
      buttons[(i + buttons.length + (e.shiftKey ? -1 : 1)) % buttons.length]?.focus()
    }
  }
  function status(label: string, solved: boolean) {
    if (completed) return
    state.textContent = label
    if (!solved) return
    completed = true
    close.disabled = true
    work.inert = true
    panel.classList.add('bz-done')
    state.textContent = ['Corrent restablert', 'Reg estabilitzat', 'Senyal sincronitzat', 'Ruta confirmada'][index]
    window.setTimeout(leave, 850)
  }
  close.onclick = leave
  window.addEventListener('keydown', onKey, true)
  close.focus({preventScroll:true})

  if (index === 0) {
    // Ports in clockwise order. Power propagates only across matching pairs.
    const turns = [1, 0, 3, 1, 1, 0, 3, 1, 0]
    const routes = [[3,1],[3,1],[3,2],[1,2],[3,1],[0,3],[0,1],[3,1],[3,1]]
    const coords = [[24,0],[48,24],[24,48],[0,24]]
    const delta = [-3,1,3,-1]
    work.innerHTML = '<div class="bz-wire"></div>'
    const grid = work.firstElementChild!
    const cells = routes.map(([a,b], i) => {
      const cell = document.createElement('button')
      cell.setAttribute('aria-label', 'Gira el tram ' + (i+1))
      cell.innerHTML = `<svg viewBox="0 0 48 48"><path d="M${coords[a]} L24 24 L${coords[b]}"/><circle cx="24" cy="24" r="5"/></svg>`
      cell.onclick = () => { turns[i]++; update() }
      grid.append(cell)
      return cell
    })
    function update() {
      const ends = routes.map((pair,i) => pair.map(p => (p+turns[i])%4))
      const live = new Set<number>()
      if (ends[0].includes(3)) live.add(0)
      for (const i of live) {
        for (const d of ends[i]) {
          if ((d === 1 && i%3 === 2) || (d === 3 && i%3 === 0)) continue
          const j = i + delta[d]
          if (ends[j]?.includes((d+2)%4)) live.add(j)
        }
      }
      cells.forEach((cell,i) => {
        cell.classList.toggle('bz-live', live.has(i))
        cell.querySelector('svg')!.style.transform = 'rotate(' + turns[i]*90 + 'deg)'
      })
      status(live.size + ' / 9 trams actius', live.size === 9 && ends[8].includes(1))
    }
    update()
  }

  if (index === 1) {
    const levels = [7,1,4], targets = [4,5,3]
    work.innerHTML = '<div class="bz-tanks">' + targets.map((goal,i) =>
      `<div><button aria-label="Afegeix aigua al dipòsit ${i+1}">+</button>
       <div class="bz-tank"><i></i><b style="bottom:${goal*12.5}%"></b></div>
       <span></span><button aria-label="Treu aigua del dipòsit ${i+1}">−</button></div>`
    ).join('') + '</div>'
    const tanks = Array.from(work.querySelectorAll<HTMLElement>('.bz-tanks > div'))
    function balance() {
      const left = 12 - levels.reduce((a,b) => a+b)
      tanks.forEach((tank,i) => {
        tank.querySelector('i')!.style.height = levels[i]*12.5+'%'
        tank.querySelector('span')!.textContent = levels[i]+' / '+targets[i]+' L'
        tank.classList.toggle('bz-live',levels[i] === targets[i])
        const [add,remove] = tank.querySelectorAll('button')
        add.disabled = !left || levels[i] === 8
        remove.disabled = !levels[i]
        add.onclick = () => { levels[i]++; balance() }
        remove.onclick = () => { levels[i]--; balance() }
      })
      status('Reserva disponible · '+left+' L', levels.every((v,i) => v === targets[i]))
    }
    balance()
  }

  if (index === 2) {
    work.innerHTML = `<div class="bz-scope">
      <svg viewBox="0 0 320 100"><path/><path/></svg>
      <label>Freqüència <output></output><input type="range" min="1" max="9" value="2"></label>
      <label>Amplitud <output></output><input type="range" min="1" max="9" value="8"></label>
    </div>`
    const [freq,amp] = work.querySelectorAll('input')
    const [wave,target] = work.querySelectorAll('path')
    function trace(f:number,a:number) {
      return Array.from({length:321},(_,x) => (x?'L':'M') + x + ' ' + (50 + a*5*Math.sin(x*f*Math.PI/160)).toFixed(2)).join('')
    }
    target.setAttribute('d',trace(5,4))
    function tune() {
      const f = Number(freq.value), a = Number(amp.value)
      wave.setAttribute('d',trace(f,a))
      work.querySelectorAll('output').forEach((tag,i) => { tag.value = String(i?a:f) })
      const score = 100 - 10 * (Math.abs(f-5)+Math.abs(a-4))
      status('Sincronia · '+score+' %',score === 100)
    }
    freq.oninput = amp.oninput = tune
    tune()
  }

  if (index === 3) {
    const route = [12], beacons = [4,10], rocks = [1,6,13,15]
    work.innerHTML = '<div class="bz-chart"><svg viewBox="0 0 100 100"><polyline/></svg></div><button class="bz-back">↶ &nbsp; Desfés el pas</button>'
    const grid = work.firstElementChild!
    const back = work.querySelector<HTMLButtonElement>('.bz-back')!
    const cells = Array.from({length:16},(_,i) => {
      const cell = document.createElement('button')
      cell.textContent = rocks.includes(i) ? '✹' : i===3 ? '★' : beacons.includes(i) ? '◈' : '·'
      if (rocks.includes(i)) cell.className = 'bz-rock'
      else if (i===3 || beacons.includes(i)) cell.className = 'bz-goal'
      cell.setAttribute('aria-label', (i===3 ? 'Destí' : beacons.includes(i) ? 'Balisa' : 'Punt')+' '+(i+1))
      cell.onclick = () => { route.push(i); plot() }
      grid.append(cell)
      return cell
    })
    function plot() {
      const here = route[route.length-1]
      const count = beacons.filter(b => route.includes(b)).length
      grid.querySelector('polyline')!.setAttribute('points',route.map(i => [i%4*25+12.5,Math.floor(i/4)*25+12.5].join(',')).join(' '))
      cells.forEach((cell,i) => {
        const distance = Math.abs(i%4-here%4)+Math.abs(Math.floor(i/4)-Math.floor(here/4))
        cell.disabled = distance!==1 || rocks.includes(i) || route.includes(i) || (i===3 && count<2)
        cell.classList.toggle('bz-live',route.includes(i))
        cell.classList.toggle('bz-here',here===i)
      })
      back.disabled = route.length === 1
      status(count+' / 2 balises · '+(count===2?'Ves a ★':'Passa per ◈'),here===3)
    }
    back.onclick = () => { route.pop(); plot() }
    plot()
  }
}
