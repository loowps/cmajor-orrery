import { describe, expect, it } from 'vitest'
import {
  clamp,
  createVoice,
  laneDefinition,
  laneDefinitions,
  laneDirectionIndexOf,
  laneIds,
  laneOutput,
  loadableSnapshotVersions,
  maxSteps,
  nextLaneDirection,
  phaseOffsetOf,
  quantizeToLane,
  resetCycleOf,
  snapshotVersion,
  type LaneDirection
} from '@/models/sequencer.model'

describe('clamp', () => {
  it('keeps values inside the bounds', () => {
    expect(clamp(-1, 0, 10)).toBe(0)
    expect(clamp(5, 0, 10)).toBe(5)
    expect(clamp(11, 0, 10)).toBe(10)
  })
})

describe('lane directions', () => {
  it('cycles forward, reverse, pendulum and back', () => {
    expect(nextLaneDirection('forward')).toBe('reverse')
    expect(nextLaneDirection('reverse')).toBe('pendulum')
    expect(nextLaneDirection('pendulum')).toBe('forward')
  })

  it('falls back to forward for an unknown direction', () => {
    expect(laneDirectionIndexOf('sideways' as LaneDirection)).toBe(0)
  })
})

describe('quantizeToLane', () => {
  const pitch = laneDefinition('pitch')

  it('rounds to the lane step', () => {
    expect(quantizeToLane(60.4, pitch)).toBe(60)
    expect(quantizeToLane(60.6, pitch)).toBe(61)
  })

  it('clamps to the lane range', () => {
    expect(quantizeToLane(200, pitch)).toBe(pitch.max)
    expect(quantizeToLane(-5, pitch)).toBe(pitch.min)
  })
})

describe('laneOutput', () => {
  it('maps a normalised value through the lane output range', () => {
    const voice = createVoice(true)
    const pitchLane = voice.lanes.pitch

    expect(laneOutput(0, pitchLane, laneDefinition('pitch'))).toBe(48)
    expect(laneOutput(0.5, pitchLane, laneDefinition('pitch'))).toBe(60)
    expect(laneOutput(1, pitchLane, laneDefinition('pitch'))).toBe(72)
  })

  it('squeezes rather than flattens when the range narrows', () => {
    const pitchLane = { ...createVoice(true).lanes.pitch, outputMin: 60, outputMax: 64 }
    const outputs = [0, 0.5, 1].map((value) =>
      laneOutput(value, pitchLane, laneDefinition('pitch'))
    )

    expect(outputs).toEqual([60, 62, 64])
  })
})

describe('voice settings', () => {
  it('reads a missing phase offset as none', () => {
    const voice = { ...createVoice(true), phaseOffset: undefined as unknown as number }

    expect(phaseOffsetOf(voice)).toBe(0)
  })

  it('keeps the phase offset and reset cycle inside the step range', () => {
    const voice = { ...createVoice(true), phaseOffset: 500, resetCycleSteps: 500 }

    expect(phaseOffsetOf(voice)).toBe(maxSteps - 1)
    expect(resetCycleOf(voice)).toBe(maxSteps)
  })
})

describe('createVoice', () => {
  it('creates every lane with a full-length value array at its defaults', () => {
    const voice = createVoice(true)

    expect(Object.keys(voice.lanes)).toEqual(laneIds)

    for (const definition of laneDefinitions) {
      const lane = voice.lanes[definition.id]

      expect(lane.values).toHaveLength(maxSteps)
      expect(lane.values.every((value) => value === definition.defaultValue)).toBe(true)
      expect(lane.length).toBe(definition.defaultLength)
      expect(lane.outputMin).toBe(definition.defaultOutputMin)
      expect(lane.outputMax).toBe(definition.defaultOutputMax)
    }
  })

  it('stores lane default values normalised', () => {
    for (const definition of laneDefinitions) {
      expect(definition.defaultValue).toBeGreaterThanOrEqual(0)
      expect(definition.defaultValue).toBeLessThanOrEqual(1)
    }
  })
})

describe('snapshot versions', () => {
  it('can load the current snapshot version', () => {
    expect(loadableSnapshotVersions).toContain(snapshotVersion)
  })
})
