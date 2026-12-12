import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

// Use the same joints during loading and in the full model.
function placeholder() {
  const model = new THREE.Group()
  const ball = new THREE.SphereGeometry(1, 16, 10)
  const part = (name: string, x: number, y: number) => {
    const node = new THREE.Group()
    node.name = name
    node.position.set(x, y, 0)
    model.add(node)
    return node
  }
  function shape(parent: THREE.Group, color: number, y: number, z: number, w: number, h: number, d: number) {
    const mesh = new THREE.Mesh(ball, new THREE.MeshStandardMaterial({ color }))
    mesh.scale.set(w,h,d)
    mesh.position.set(0,y,z)
    parent.add(mesh)
  }
  const helmet = part('Helmet',0,1.235)
  shape(helmet,0xfffbee,0,0,.446,.413,.421)
  shape(helmet,0x0e2943,.05,.18,.407,.311,.33)
  shape(part('Suit',0,.48),0xff621c,.17,0,.29,.32,.25)
  for(const s of [-1,1]) {
    const suffix = s === -1 ? 'Left' : 'Right'
    shape(part('Arm'+suffix,s*.34,.803),0xff7926,-.19,0,.105,.23,.112)
    shape(part('Leg'+suffix,s*.146,.431),0x293144,-.203,.02,.13,.228,.15)
  }
  return model
}

export function createPilot() {
  const root = new THREE.Group()
  const rig = new THREE.Group()
  root.add(rig)
  const preview = placeholder()
  rig.add(preview)
  function joints(model: THREE.Group) {
    const get = (name: string) => model.getObjectByName(name)!
    return {
      helmet: get('Helmet'), suit: get('Suit'),
      arms: [get('ArmLeft'), get('ArmRight')],
      legs: [get('LegLeft'), get('LegRight')],
    }
  }
  let pose = joints(preview)
  new GLTFLoader().load('./pilot.glb', ({scene}) => {
    scene.traverse(obj => {
      if(obj instanceof THREE.Mesh) obj.castShadow = true
    })
    pose = joints(scene)
    rig.remove(preview)
    preview.traverse(obj => {
      if(obj instanceof THREE.Mesh) {
        obj.geometry.dispose()
        obj.material.dispose()
      }
    })
    rig.add(scene)
  }, undefined, error => console.warn('Using lightweight pilot',error))

  // Contact shadow remains visible on devices without shadow maps.
  for(let i=0;i<3;i++) {
    const disk = new THREE.Mesh(
      new THREE.CircleGeometry(.33+i*.09, 24),
      new THREE.MeshBasicMaterial({color:0x061126, transparent:true, opacity:.21-i*.054, depthWrite:false})
    )
    disk.rotation.x = -Math.PI/2
    disk.position.y = .022
    root.add(disk)
  }

  let previous = 0, stride = 0, motion = 0
  function update(t:number, speed:number) {
    const dt = THREE.MathUtils.clamp(t-previous,0,.08)
    previous = t
    motion = THREE.MathUtils.damp(motion,THREE.MathUtils.clamp(speed,0,1),19,dt)
    stride += dt * (6 + motion*7)
    const swing = Math.sin(stride)*motion
    const bounce = .074 * motion * Math.sin(stride)**2
    const breath = Math.sin(t*2.7)*(1-motion)
    rig.position.y = bounce
    pose.helmet.rotation.set(-.29 + .09*motion + .022*breath,.13*Math.sin(t*1.65)*(1-motion),swing*.045)
    pose.helmet.position.y = 1.235 + .013*breath
    pose.helmet.position.z = .09*motion
    pose.suit.rotation.set(.13*motion,-.105*swing,0)
    pose.suit.position.y = .48 + .008*breath
    for(let i=0;i<2;i++) {
      const side = i===0 ? -1 : 1
      pose.arms[i].rotation.set(-.09+side*swing*.74,0,side*(.04+motion*.17+.03*breath))
      pose.legs[i].rotation.x = -side*swing*.76
      pose.legs[i].position.y = .431 + motion*.092*Math.max(0,side*Math.cos(stride))
    }
  }
  return { root, update }
}
