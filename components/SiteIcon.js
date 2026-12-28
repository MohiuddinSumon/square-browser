/**
 * Copyright (c) 2025 SquareBrowser Contributors
 *
 * SiteIcon — a letter tile standing in for a website's favicon.
 *
 * Deliberately not a downloaded favicon: the home screen used to ask Google for every icon,
 * which told Google the domain of each bookmark and most-visited site.
 */
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { hostOf } from '../utils/url';
import { tileColor } from '../utils/siteColors';

const SiteIcon = ({ url, size = 36 }) => {
  // en.wikipedia.org and m.youtube.com get the W and Y people look for.
  const host = hostOf(url).replace(/^(?:[a-z]{2}|mobile|m)\.(?=[^.]{3,}\.)/, '');
  return (
    <View
      style={[styles.tile, { width: size, height: size, borderRadius: size * 0.26, backgroundColor: tileColor(host) }]}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      <Text style={[styles.letter, { fontSize: size * 0.46 }]} allowFontScaling={false}>
        {(host.charAt(0) || '?').toUpperCase()}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  tile: { alignItems: 'center', justifyContent: 'center' },
  letter: { color: '#FFFFFF', fontWeight: '600' },
});

export default SiteIcon;
