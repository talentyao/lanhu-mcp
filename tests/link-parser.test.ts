import { describe, it, expect } from 'vitest'
import { parseLanhuUrl, resolveImageId } from '../src/utils/link-parser.js'

describe('parseLanhuUrl', () => {
  it('parses full URL with fragment params', () => {
    const url = 'https://lanhuapp.com/web/#/item/project/stage?tid=team1&pid=proj1&image_id=img1'
    const result = parseLanhuUrl(url)
    expect(result).toEqual({
      teamId: 'team1',
      projectId: 'proj1',
      imageId: 'img1',
      childId: undefined,
      versionId: undefined,
    })
  })

  it('parses URL with product path', () => {
    const url = 'https://lanhuapp.com/web/#/item/project/product?tid=t2&pid=p2&docId=d2&versionId=v2'
    const result = parseLanhuUrl(url)
    expect(result).toEqual({
      teamId: 't2',
      projectId: 'p2',
      imageId: 'd2',
      childId: undefined,
      versionId: 'v2',
    })
  })

  it('parses bare params string', () => {
    const url = 'tid=t3&pid=p3&image_id=i3'
    const result = parseLanhuUrl(url)
    expect(result).toEqual({
      teamId: 't3',
      projectId: 'p3',
      imageId: 'i3',
      childId: undefined,
      versionId: undefined,
    })
  })

  it('parses child param from detailDetach URL', () => {
    const url = 'https://lanhuapp.com/web/#/item/project/detailDetach?pid=p&tid=t&image_id=parent&child=child1&fromEditor=true'
    const result = parseLanhuUrl(url)
    expect(result.childId).toBe('child1')
    expect(result.imageId).toBe('parent')
  })

  it('throws on missing pid', () => {
    expect(() => parseLanhuUrl('https://lanhuapp.com/web/#/item?tid=t1')).toThrow('pid')
  })

  it('throws on missing tid', () => {
    expect(() => parseLanhuUrl('https://lanhuapp.com/web/#/item?pid=p1')).toThrow('tid')
  })
})

describe('resolveImageId', () => {
  const params = parseLanhuUrl('https://lanhuapp.com/web/#/item?tid=t&pid=p&image_id=parent&child=child1')

  it('prefers explicit image_id', () => {
    expect(resolveImageId(params, 'explicit')).toEqual({ imageId: 'explicit', source: 'explicit' })
  })

  it('prefers child over url image_id', () => {
    expect(resolveImageId(params)).toEqual({ imageId: 'child1', source: 'child' })
  })

  it('falls back to url image_id', () => {
    const noChild = parseLanhuUrl('https://lanhuapp.com/web/#/item?tid=t&pid=p&image_id=parent')
    expect(resolveImageId(noChild)).toEqual({ imageId: 'parent', source: 'url' })
  })

  it('throws when nothing available', () => {
    const none = parseLanhuUrl('https://lanhuapp.com/web/#/item?tid=t&pid=p')
    expect(() => resolveImageId(none)).toThrow('ID')
  })
})
