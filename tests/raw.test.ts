import { describe, it, expect } from 'vitest'
import { extractArtboards, toRawDesign, countNodes } from '../src/core/raw.js'

/** 模拟真实蓝湖 Sketch JSON：坐标直接挂 layer 上，画板以绝对坐标排布 */
const sketch = {
  board: {
    name: '军团02', width: 1500, height: 1280,
    visible: [
      {
        type: 'layerSection', name: '画板A',
        bounds: { top: 0, left: 0, right: 720, bottom: 1280 },
        layers: [
          { type: 'textLayer', name: '标题', left: 100, top: 200, width: 180, height: 28, visible: true,
            textInfo: { text: '军团', size: 24, color: { r: 255, g: 0, b: 0 }, bold: true, fontPostScriptName: 'FZY4JW--GB1-0' } },
          { type: 'layerSection', name: '组', left: 0, top: 0, width: 0, height: 0, visible: true,
            layers: [
              { type: 'layer', name: '图标', left: 300, top: 400, width: 48, height: 48, visible: true, isAsset: true },
            ] },
        ],
      },
      {
        type: 'layerSection', name: '画板B',
        bounds: { top: 0, left: 750, right: 1470, bottom: 1280 },
        layers: [
          { type: 'layer', name: '按钮', left: 850, top: 900, width: 200, height: 73, visible: true },
        ],
      },
    ],
  },
  sliceScale: 2,
}

describe('extractArtboards', () => {
  it('extracts artboard bounds and child count', () => {
    const arts = extractArtboards(sketch)
    expect(arts).toHaveLength(2)
    expect(arts[0]).toEqual({ name: '画板A', left: 0, top: 0, width: 720, height: 1280, children: 2 })
    expect(arts[1]).toEqual({ name: '画板B', left: 750, top: 0, width: 720, height: 1280, children: 1 })
  })
})

describe('toRawDesign', () => {
  const raw = toRawDesign(sketch)

  it('keeps local coordinates relative to artboard origin', () => {
    expect(raw.nodes['画板A'][0]).toMatchObject({ name: '标题', x: 100, y: 200, width: 180, height: 28 })
    expect(raw.nodes['画板B'][0]).toMatchObject({ name: '按钮', x: 100, y: 900 })
  })

  it('preserves text content and style', () => {
    const title = raw.nodes['画板A'][0]
    expect(title.type).toBe('text')
    expect(title.textStyle).toEqual({
      text: '军团', size: 24, color: '#FF0000', bold: true,
      font: 'FZY4JW--GB1-0', align: undefined, leading: undefined,
    })
  })

  it('preserves nested hierarchy', () => {
    const group = raw.nodes['画板A'][1]
    expect(group.type).toBe('container')
    expect(group.children?.[0]).toMatchObject({ name: '图标', type: 'image', x: 300, y: 400 })
  })

  it('drops invisible layers', () => {
    const withHidden = structuredClone(sketch)
    withHidden.board.visible[0].layers.push({ type: 'layer', name: '隐藏', left: 0, top: 0, width: 10, height: 10, visible: false })
    expect(toRawDesign(withHidden).nodes['画板A']).toHaveLength(2)
  })

  it('counts nested nodes', () => {
    expect(countNodes(raw.nodes['画板A'])).toBe(3)
  })
})
