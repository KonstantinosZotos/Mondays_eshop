/**
 * Where the app finds the API. Development builds read EXPO_PUBLIC_API_URL
 * from .env.local (your Mac on the Wi-Fi); store builds use the live site,
 * which serves the API under /api and the login under /_allauth.
 */
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'https://order.mondayscafe.gr'
