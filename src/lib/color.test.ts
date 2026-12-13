import { describe, expect, it } from 'vitest'
import { colorDistance, colorFamily, deltaE2000, hexToRgb, normalizeHex, rgbToHex, hexToHsl, hslToRgb, mixHex } from './color'

describe('hex helpers', () => {
  it('normalises short and long hex', () => {
    expect(normalizeHex('abc')).toBe('#AABBCC')
    expect(normalizeHex('#873d52')).toBe('#873D52')
    expect(normalizeHex(' #FFF ')).toBe('#FFFFFF')
    expect(normalizeHex('#12345')).toBeNull()
    expect(normalizeHex('red')).toBeNull()
  })
  it('round-trips rgb', () => {
    expect(rgbToHex(hexToRgb('#873D52'))).toBe('#873D52')
  })
  it('round-trips hsl', () => {
    expect(rgbToHex(hslToRgb(hexToHsl('#D9CBE9')))).toBe('#D9CBE9')
  })
  it('mixes colours', () => {
    expect(mixHex('#000000', '#FFFFFF', 0.5)).toBe('#808080')
  })
})

describe('CIEDE2000', () => {
  // Reference pairs from Sharma, Wu & Dalal (2005) test data
  it.each([
    [{ L: 50, a: 2.6772, b: -79.7751 }, { L: 50, a: 0, b: -82.7485 }, 2.0425],
    [{ L: 50, a: 3.1571, b: -77.2803 }, { L: 50, a: 0, b: -82.7485 }, 2.8615],
    [{ L: 50, a: 2.5, b: 0 }, { L: 50, a: 0, b: -2.5 }, 4.3065],
    [{ L: 60.2574, a: -34.0099, b: 36.2677 }, { L: 60.4626, a: -34.1751, b: 39.4387 }, 1.2644],
    [{ L: 2.0776, a: 0.0795, b: -1.135 }, { L: 0.9033, a: -0.0636, b: -0.5514 }, 0.9082],
  ])('matches reference value %#', (a, b, expected) => {
    expect(deltaE2000(a, b)).toBeCloseTo(expected, 3)
  })
  it('is zero for identical colours and symmetric', () => {
    expect(colorDistance('#873D52', '#873D52')).toBeCloseTo(0, 6)
    expect(colorDistance('#873D52', '#EBC4D2')).toBeCloseTo(colorDistance('#EBC4D2', '#873D52'), 6)
  })
})

describe('colorFamily', () => {
  it.each([
    ['#B3243A', 'red'],
    ['#F2A7C3', 'pink'],
    ['#6F8FD0', 'blue'],
    ['#9FB39A', 'green'],
    ['#C9B6E4', 'purple'],
    ['#F4E8D6', 'nude'],
    ['#808080', 'neutral'],
    ['#F3E09A', 'yellow'],
    ['#5A3A2A', 'brown'],
  ])('%s → %s', (hex, family) => {
    expect(colorFamily(hex)).toBe(family)
  })
})
