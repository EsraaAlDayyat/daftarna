// Firebase's google-services.json is kept out of git, like the web's .env.
// Locally it sits next to this file; on EAS it comes from the GOOGLE_SERVICES_JSON file variable.
module.exports = ({ config }) => ({
  ...config,
  android: {
    ...config.android,
    googleServicesFile: process.env.GOOGLE_SERVICES_JSON ?? "./google-services.json",
  },
});
