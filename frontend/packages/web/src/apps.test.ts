import { describe, expect, it } from 'vitest'

import { APP_LINKS, appPlatform, badgesFor } from './apps'

const ANDROID =
  'Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36'
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 27_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.3 Mobile/15E148 Safari/604.1'
const MAC_OR_IPAD =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.3 Safari/605.1.15'
const WINDOWS =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36'

describe('appPlatform', () => {
  it('tells Android phones, iPhones and iPads from computers', () => {
    expect(appPlatform(ANDROID)).toBe('android')
    expect(appPlatform(IPHONE)).toBe('ios')
    expect(appPlatform(MAC_OR_IPAD, 5)).toBe('ios') // an iPad asking for the desktop page
    expect(appPlatform(MAC_OR_IPAD, 0)).toBeNull() // a Mac
    expect(appPlatform(WINDOWS)).toBeNull()
  })
})

describe('badgesFor', () => {
  it("shows the phone's own store, or every published store on computers", () => {
    expect(badgesFor('android')).toEqual(['android'])
    expect(badgesFor('ios')).toEqual(['ios'])
    expect(badgesFor(null)).toEqual(['ios', 'android'])
    expect(APP_LINKS.ios).toBe('https://apps.apple.com/gr/app/mondays-cafe/id6849226202')
  })
})
