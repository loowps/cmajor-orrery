import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  laneDirections,
  laneIds,
  laneIndexOf,
  maxSteps,
  sceneCount
} from '@/models/sequencer.model'

const patchSource = readFileSync(
  resolve(import.meta.dirname, '../../../public/Orrery.cmajor'),
  'utf8'
)

function patchConstant(name: string): number {
  const match = patchSource.match(new RegExp(`\\blet\\s+${name}\\s*=\\s*(\\d+)\\s*;`))

  if (!match) {
    throw new Error(`Orrery.cmajor declares no constant named ${name}`)
  }

  return Number(match[1])
}

function capitalised(word: string): string {
  return word[0].toUpperCase() + word.slice(1)
}

describe('constants shared with Orrery.cmajor', () => {
  it('declares the same board dimensions', () => {
    expect(patchConstant('maxSteps')).toBe(maxSteps)
    expect(patchConstant('sceneCount')).toBe(sceneCount)
    expect(patchConstant('laneCount')).toBe(laneIds.length)
  })

  it.each(laneIds)('numbers the %s lane the same way', (laneId) => {
    expect(patchConstant(`lane${capitalised(laneId)}`)).toBe(laneIndexOf(laneId))
  })

  it.each(laneDirections)('numbers the %s direction the same way', (direction) => {
    expect(patchConstant(`direction${capitalised(direction)}`)).toBe(
      laneDirections.indexOf(direction)
    )
  })
})
