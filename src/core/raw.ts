/**
 * 原始 Sketch JSON 提取层。
 *
 * 蓝湖 API 返回的 Sketch JSON 里，图层坐标通常是绝对大画布坐标，
 * 并且直接挂在 layer 上（left/top/width/height），而不是 frame 子对象。
 * 原 parser.ts 只认 frame/bounds，导致 class 全空、坐标丢失。
 *
 * 本模块保留完整坐标 / 层级 / 文字样式，供 LayaAir 等 UI 自动生成流水线使用。
 */

export interface RawBounds {
  top: number
  left: number
  right: number
  bottom: number
}

export interface RawArtboard {
  name: string
  left: number
  top: number
  width: number
  height: number
  children: number
}

export type RawNodeType = 'container' | 'text' | 'image' | 'shape' | 'unknown'

export interface RawTextStyle {
  text: string
  size?: number
  color?: string
  bold?: boolean
  font?: string
  align?: string
  leading?: number
}

export interface RawNode {
  name: string
  type: RawNodeType
  /** 相对所属画板左上角的坐标 */
  x: number
  y: number
  width: number
  height: number
  visible: boolean
  textStyle?: RawTextStyle
  children?: RawNode[]
}

export interface RawDesignResult {
  boardName: string
  boardWidth: number
  boardHeight: number
  sliceScale: number
  artboards: RawArtboard[]
  /** 按画板名索引的节点树 */
  nodes: Record<string, RawNode[]>
}

function num(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : 0
}

function colorToHex(c: any): string | undefined {
  if (!c) return undefined
  const r = num(c.r ?? c.red)
  const g = num(c.g ?? c.green)
  const b = num(c.b ?? c.blue)
  if (r === 0 && g === 0 && b === 0 && !c.r && !c.red) return undefined
  const hex = (v: number) => Math.round(v).toString(16).padStart(2, '0')
  return `#${hex(r)}${hex(g)}${hex(b)}`.toUpperCase()
}

/** 真实蓝湖数据把坐标直接挂 layer 上；Figma 风格则放在 frame/bounds 里 */
function layerBox(layer: any): { left: number; top: number; width: number; height: number; bounds?: RawBounds } {
  const frame = layer?.frame ?? layer?.bounds
  const bounds = layer?._orgBounds ?? layer?.bounds
  return {
    left: num(layer?.left ?? frame?.left ?? bounds?.left),
    top: num(layer?.top ?? frame?.top ?? bounds?.top),
    width: num(layer?.width ?? frame?.width),
    height: num(layer?.height ?? frame?.height),
    bounds: bounds && typeof bounds === 'object' ? bounds : undefined,
  }
}

function classifyLayer(layer: any): RawNodeType {
  const type = String(layer?.type ?? '')
  if (type === 'textLayer' || type === 'text' || layer?.textInfo) return 'text'
  if (layer?.isAsset || layer?.isSlice || layer?.images || layer?.image?.imageUrl || layer?.ddsImage?.imageUrl) return 'image'
  if (type === 'layerSection' || type === 'groupLayer' || (layer?.layers?.length ?? 0) > 0) return 'container'
  if (type.includes('shape') || type.includes('rect') || type.includes('oval') || layer?.fills?.length) return 'shape'
  return 'unknown'
}

function toNode(layer: any, originX: number, originY: number): RawNode | null {
  if (!layer || layer.visible === false || layer.opacity === 0) return null
  const name = String(layer.name ?? '')
  if (name.startsWith('__lanhu') || name.startsWith('_annotation')) return null

  const box = layerBox(layer)
  const node: RawNode = {
    name,
    type: classifyLayer(layer),
    x: box.left - originX,
    y: box.top - originY,
    width: box.width,
    height: box.height,
    visible: layer.visible !== false,
  }

  if (node.type === 'text') {
    const ti = layer.textInfo ?? layer.textStyle ?? {}
    const rawText = ti.text ?? layer.textContent ?? layer.text ?? layer.value ?? ''
    node.textStyle = {
      text: typeof rawText === 'string' ? rawText : String(rawText ?? ''),
      size: num(ti.size ?? ti.fontSize) || undefined,
      color: colorToHex(ti.color),
      bold: Boolean(ti.bold),
      font: ti.fontPostScriptName ?? ti.fontName ?? undefined,
      align: ti.justification ?? ti.align ?? undefined,
      leading: num(ti.leading ?? ti.lineHeight) || undefined,
    }
  }

  const children = (layer.layers ?? layer.children ?? [])
    .map((c: any) => toNode(c, originX, originY))
    .filter((n: RawNode | null): n is RawNode => n !== null)
  if (children.length) node.children = children

  return node
}

/** 从 Sketch JSON 提取画板列表 */
export function extractArtboards(sketchData: any): RawArtboard[] {
  const visible = sketchData?.board?.visible
  if (!Array.isArray(visible)) return []
  return visible
    .filter((l: any) => l?.type === 'layerSection' && l?.bounds)
    .map((l: any) => ({
      name: String(l.name ?? ''),
      left: num(l.bounds.left),
      top: num(l.bounds.top),
      width: num(l.bounds.right) - num(l.bounds.left),
      height: num(l.bounds.bottom) - num(l.bounds.top),
      children: (l.layers ?? []).length,
    }))
}

/**
 * 把完整 Sketch JSON 转成保留坐标/层级/文字样式的节点树。
 * 坐标已减去画板 origin，可直接作为 UI 局部坐标使用。
 */
export function toRawDesign(sketchData: any): RawDesignResult {
  const visible = sketchData?.board?.visible
  const artboards: RawArtboard[] = []
  const nodes: Record<string, RawNode[]> = {}

  if (Array.isArray(visible)) {
    for (const layer of visible) {
      if (layer?.type !== 'layerSection' || !layer?.bounds) continue
      const ox = num(layer.bounds.left)
      const oy = num(layer.bounds.top)
      const name = String(layer.name ?? '')
      artboards.push({
        name,
        left: ox,
        top: oy,
        width: num(layer.bounds.right) - ox,
        height: num(layer.bounds.bottom) - oy,
        children: (layer.layers ?? []).length,
      })
      nodes[name] = (layer.layers ?? [])
        .map((c: any) => toNode(c, ox, oy))
        .filter((n: RawNode | null): n is RawNode => n !== null)
    }
  }

  return {
    boardName: String(sketchData?.board?.name ?? ''),
    boardWidth: num(sketchData?.board?.width),
    boardHeight: num(sketchData?.board?.height),
    sliceScale: num(sketchData?.sliceScale ?? 2) || 2,
    artboards,
    nodes,
  }
}

/** 统计节点数量（含嵌套） */
export function countNodes(nodes: RawNode[]): number {
  let n = 0
  for (const node of nodes) {
    n += 1
    if (node.children?.length) n += countNodes(node.children)
  }
  return n
}
