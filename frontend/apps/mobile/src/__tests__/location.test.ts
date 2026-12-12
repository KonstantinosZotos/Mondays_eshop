import * as Location from 'expo-location'

import { currentPosition } from '../lib/location'

jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  requestForegroundPermissionsAsync: jest.fn(),
  getLastKnownPositionAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
}))

const mocked = jest.mocked(Location)
const athens = { coords: { latitude: 37.98, longitude: 23.73 } }

beforeEach(() => {
  jest.resetAllMocks()
  mocked.requestForegroundPermissionsAsync.mockResolvedValue({ granted: true } as never)
})

it('uses a recent location without waiting for a new one', async () => {
  mocked.getLastKnownPositionAsync.mockResolvedValue(athens as never)
  await expect(currentPosition()).resolves.toEqual({ latitude: 37.98, longitude: 23.73 })
  expect(mocked.getCurrentPositionAsync).not.toHaveBeenCalled()
})

it('asks for a new location when there is no recent one', async () => {
  mocked.getLastKnownPositionAsync.mockResolvedValue(null)
  mocked.getCurrentPositionAsync.mockResolvedValue(athens as never)
  await expect(currentPosition()).resolves.toEqual({ latitude: 37.98, longitude: 23.73 })
})

it('gives up when the phone never answers', async () => {
  jest.useFakeTimers()
  mocked.getLastKnownPositionAsync.mockResolvedValue(null)
  mocked.getCurrentPositionAsync.mockReturnValue(new Promise(() => {}))
  const result = currentPosition()
  const check = expect(result).rejects.toThrow('timed out')
  await jest.advanceTimersByTimeAsync(15_000)
  await check
  jest.useRealTimers()
})

it('fails when the customer says no', async () => {
  mocked.requestForegroundPermissionsAsync.mockResolvedValue({ granted: false } as never)
  await expect(currentPosition()).rejects.toThrow('denied')
})
