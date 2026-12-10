/**
 * The app's settings are in app.json; this adds what can't be written there.
 *
 * google-services.json (Firebase, for Android notifications) is kept out of
 * git. Builds on EAS get it from the EAS environment variable
 * GOOGLE_SERVICES_JSON (a file); on this Mac it's read from the app's folder.
 */
module.exports = ({ config }) => ({
  ...config,
  android: {
    ...config.android,
    googleServicesFile: process.env.GOOGLE_SERVICES_JSON ?? './google-services.json',
  },
})
