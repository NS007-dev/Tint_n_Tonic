/**
 * MediaPipe Hand Landmarker output, reduced to what Try-On needs.
 * Coordinates are normalised to the input image (0..1, y down); z is relative depth.
 * See https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker
 */

export interface Landmark {
  x: number
  y: number
  z?: number
}

export type Handedness = 'Left' | 'Right'

export interface HandObservation {
  landmarks: Landmark[] // 21 points
  handedness: Handedness
  score: number
}

export const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky'] as const
export type Finger = (typeof FINGERS)[number]

export const FINGER_LABELS: Record<Finger, string> = {
  thumb: 'Thumb',
  index: 'Index',
  middle: 'Middle',
  ring: 'Ring',
  pinky: 'Little',
}

/** Landmark indices per finger: tip, the joint below it (DIP; IP for the thumb), PIP/MCP, base. */
export const FINGER_JOINTS: Record<Finger, { tip: number; dip: number; pip: number; mcp: number }> = {
  thumb: { tip: 4, dip: 3, pip: 2, mcp: 1 },
  index: { tip: 8, dip: 7, pip: 6, mcp: 5 },
  middle: { tip: 12, dip: 11, pip: 10, mcp: 9 },
  ring: { tip: 16, dip: 15, pip: 14, mcp: 13 },
  pinky: { tip: 20, dip: 19, pip: 18, mcp: 17 },
}

export const WRIST = 0
export const INDEX_MCP = 5
export const PINKY_MCP = 17
