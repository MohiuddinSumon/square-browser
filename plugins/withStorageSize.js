// Copyright (c) 2025 SquareBrowser Contributors
//
// Expo config plugin: raises AsyncStorage's database limit on Android from 6 MB to 200 MB.
//
// Browsing history is permanent, so it only ever grows. At the default limit every save
// (history, settings, tabs) would start failing once the database is full. `expo prebuild`
// regenerates gradle.properties, so the setting is re-applied on every prebuild.
const { withGradleProperties } = require('@expo/config-plugins');

module.exports = (config) =>
  withGradleProperties(config, (cfg) => {
    const key = 'AsyncStorage_db_size_in_MB';
    cfg.modResults = cfg.modResults.filter((item) => !(item.type === 'property' && item.key === key));
    cfg.modResults.push({ type: 'property', key, value: '200' });
    return cfg;
  });
