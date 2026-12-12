import { describe, expect, it } from 'vitest'
import {
  lanePositionAt,
  laneReadIndexAt,
  laneValueIndex,
  resolvePattern
} from '@/models/pattern-resolver'
import {
  createVoice,
  type LaneDirection,
  type LaneState,
  type Voice
} from '@/models/sequencer.model'

function laneWith(overrides: Partial<LaneState>): LaneState {
  return { ...createVoice(true).lanes.pitch, ...overrides }
}

function readIndices(lane: LaneState, count: number, phase = 0): number[] {
  return Array.from({ length: count }, (_unused, readIndex) =>
    laneValueIndex(lane, readIndex, phase)
  )
}

function voiceWithTriggers(triggerAt: (slot: number) => boolean): Voice {
  const voice = createVoice(true)
  voice.lanes.trigger.values = voice.lanes.trigger.values.map((_value, slot) =>
    triggerAt(slot) ? 1 : 0
  )
  return voice
}

function cyclePitch(voice: Voice, normalisedValues: number[]): void {
  voice.lanes.pitch.length = normalisedValues.length
  normalisedValues.forEach((value, index) => (voice.lanes.pitch.values[index] = value))
}

describe('laneValueIndex', () => {
  it.each<[LaneDirection, number[]]>([
    ['forward', [2, 3, 4, 5, 2, 3, 4]],
    ['reverse', [2, 5, 4, 3, 2, 5, 4]],
    ['pendulum', [2, 3, 4, 5, 4, 3, 2]]
  ])('walks a %s window', (direction, expected) => {
    const lane = laneWith({ start: 2, length: 4, direction })

    expect(readIndices(lane, 7)).toEqual(expected)
  })

  it('rotates inside the window by the lane offset', () => {
    const lane = laneWith({ start: 0, length: 4, offset: 1 })

    expect(readIndices(lane, 4)).toEqual([1, 2, 3, 0])
  })

  it('wraps the voice phase inside each lane length', () => {
    const lane = laneWith({ start: 0, length: 5 })

    expect(laneValueIndex(lane, 0, 7)).toBe(2)
  })

  it('stays on the window start when the window is a single cell', () => {
    const lane = laneWith({ start: 9, length: 1, direction: 'pendulum' })

    expect(readIndices(lane, 3)).toEqual([9, 9, 9])
  })
})

describe('lanePositionAt', () => {
  it('wraps at the reset cycle', () => {
    const voice = { ...createVoice(true), resetCycleSteps: 16 }

    expect(lanePositionAt(voice, 20)).toBe(4)
  })

  it('carries on from the pass origin when free-running', () => {
    const voice = { ...createVoice(true), resetCycleSteps: 0 }

    expect(lanePositionAt(voice, 3, { position: 5, noteIndex: 0 })).toBe(8)
  })
})

describe('resolvePattern', () => {
  it('turns the default voice into one note per slot', () => {
    const voice = createVoice(true)
    const pattern = resolvePattern(voice)

    expect(pattern.slots).toEqual(new Array(16).fill('trigger'))
    expect(pattern.notes).toHaveLength(16)
    expect(pattern.notes[0]).toEqual({
      startSlot: 0,
      span: 1,
      pitch: 60,
      velocity: 95,
      gate: 58,
      nudge: 0,
      ratchet: 1,
      rate: 100
    })
  })

  it('extends a note through held slots', () => {
    const voice = voiceWithTriggers((slot) => slot % 8 === 0)
    voice.lanes.hold.values.fill(1)

    const pattern = resolvePattern(voice)

    expect(pattern.slots).toEqual([
      'trigger',
      ...new Array(7).fill('hold'),
      'trigger',
      ...new Array(7).fill('hold')
    ])
    expect(pattern.notes.map((note) => [note.startSlot, note.span])).toEqual([
      [0, 8],
      [8, 8]
    ])
  })

  it('rests where neither trigger nor hold passes its threshold', () => {
    const voice = voiceWithTriggers((slot) => slot % 4 === 0)

    const pattern = resolvePattern(voice)

    expect(pattern.slots.slice(0, 4)).toEqual(['trigger', 'rest', 'rest', 'rest'])
    expect(pattern.notes).toHaveLength(4)
  })

  it('does not hold a slot when no note precedes it', () => {
    const voice = voiceWithTriggers((slot) => slot === 2)
    voice.lanes.hold.values.fill(1)

    expect(resolvePattern(voice).slots.slice(0, 4)).toEqual(['rest', 'rest', 'trigger', 'hold'])
  })

  it('silences every slot at zero density', () => {
    const voice = { ...createVoice(true), density: 0 }
    voice.lanes.trigger.values.fill(0.99)

    expect(resolvePattern(voice).notes).toHaveLength(0)
  })

  it('advances per-note lanes once per note rather than per slot', () => {
    const voice = voiceWithTriggers((slot) => slot % 2 === 0)
    cyclePitch(voice, [0, 0.5, 1])

    const pitches = resolvePattern(voice).notes.map((note) => note.pitch)

    expect(pitches.slice(0, 4)).toEqual([48, 60, 72, 48])
  })

  it('restarts the per-note lanes at the reset cycle', () => {
    const voice = { ...createVoice(true), patternLength: 32, resetCycleSteps: 16 }
    cyclePitch(voice, [0, 0.5, 1])

    expect(resolvePattern(voice).notes[16].pitch).toBe(48)
  })

  it('keeps counting notes across the pattern when free-running', () => {
    const voice = { ...createVoice(true), patternLength: 32, resetCycleSteps: 0 }
    cyclePitch(voice, [0, 0.5, 1])

    expect(resolvePattern(voice).notes[16].pitch).toBe(60)
  })

  it('reads per-note lanes from the note index the pass origin carries', () => {
    const voice = { ...createVoice(true), resetCycleSteps: 0 }
    cyclePitch(voice, [0, 0.5, 1])

    const pattern = resolvePattern(voice, { position: 0, noteIndex: 1 })

    expect(pattern.notes[0].pitch).toBe(60)
  })
})

describe('laneReadIndexAt', () => {
  it('follows the note a slot belongs to for per-note lanes', () => {
    const voice = voiceWithTriggers((slot) => slot % 4 === 0)
    voice.lanes.hold.values.fill(1)
    const pattern = resolvePattern(voice)

    expect(laneReadIndexAt(voice, 'pitch', pattern, 6)).toBe(1)
    expect(laneReadIndexAt(voice, 'trigger', pattern, 6)).toBe(6)
  })
})
